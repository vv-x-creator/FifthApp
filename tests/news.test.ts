import { afterEach, beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { kindOf, readWeather } from '../server/weather';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { newSave, parseSave, type Save } from '../src/app/save';
import { HomeScene } from '../src/app/scenes';
import { drawFall } from '../src/display/weather';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import type { WeatherKind } from '../src/family/protocol';
import type { Button } from '../src/games/types';
import { asPresent, presentIn, PRESENT_KINDS, PRESENTS } from '../src/gifts';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { WeatherClient } from '../src/weather';
import { choose, pick } from './menu';

const NOON = new Date(2026, 5, 10, 12).getTime();
const DAY = 86_400_000;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

function phone(name: string, pet: Partial<Pet> = {}) {
  const save = { ...newSave(clock, 'en'), surprise: { day: 1e6, feted: 99 }, cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher', 'scarf'] as Save['outfits'] };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...pet };
  save.daily = { day: Math.floor(NOON / DAY), tasks: [], done: [] };
  const app = new App({ save, now: () => clock, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const files = new Map<string, string>();
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const asked: string[] = [];
  const net = { up: true };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    asked.push(new URL(url).pathname);
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const weather = app.weather = new WeatherClient(app, 'https://x.test', store, 'weather', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, weather, store, send, asked, net, wait, press };
}
const settle = () => new Promise((done) => setTimeout(done, 60));
async function twoPhones() {
  const [a, b] = [phone('LUNA'), phone('PULLA')];
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b] as const;
}

// --- Together on a visit ---

it('lets the host and the visitor wave, have coffee and play, seen on both phones', async () => {
  const [a, b] = await twoPhones();
  choose(b.app, 'more', 'FAMILY', 'VISIT', 'ÄITI');
  b.wait(1500);
  await settle();
  await a.family.beat();
  a.wait(1700); // VILLE IS HERE
  a.app.home();
  a.press('B');
  expect(a.app.describe()).toBe('QUICK MENU menu: WITH VILLE');
  pick(a.app, 'WITH VILLE', 'HAVE COFFEE');
  expect(a.app.describe()).toBe('COFFEE?');
  expect(a.app.pet.happy).toBe(60);
  await settle();
  await b.family.beat();
  b.wait(100);
  expect(b.app.describe()).toBe('ÄITI: COFFEE?');
  expect(b.app.pet.happy).toBe(60);
  b.wait(4000);
  expect(b.app.describe()).toContain('LUNA is visiting');
  // And back. The joy comes once a day.
  a.wait(4000);
  b.press('B');
  pick(b.app, 'WAVE');
  await settle();
  await a.family.beat();
  a.wait(100);
  expect(a.app.describe()).toBe('VILLE: HELLO!');
  expect([a.app.pet.happy, b.app.pet.happy]).toEqual([60, 60]);
  a.wait(4000);
  // Each is shown once.
  await a.family.beat();
  a.wait(100);
  expect(a.app.describe()).toContain('Your adult LUNA');
  // Too late once the visitor has gone.
  a.press('B');
  pick(a.app, 'WITH VILLE');
  clock += 5 * 60_000;
  await a.family.beat();
  a.press('B');
  expect(a.app.describe()).toBe('ALREADY LEFT');
});

it('passes on only what those who know each other do, and forgets it soon', async () => {
  const [a, b] = await twoPhones();
  const c = phone('OUTO');
  await c.family.join('Outo', null);
  const äiti = b.family.relatives[0]!;
  const seen = async () => (await (await a.send('https://x.test/here', { method: 'POST', body: '{}', headers: { Authorization: `Bearer ${a.app.save.family!.token}` } })).json() as { acts: unknown[] }).acts;
  const act = async (p: typeof a, acts: unknown[]) => { await p.send('https://x.test/here', { method: 'POST', body: JSON.stringify({ acts }), headers: { Authorization: `Bearer ${p.app.save.family!.token}` } }); };
  const wave = (id: string, kind = 'wave') => ({ id: id.repeat(24), to: äiti.id, kind });
  await act(c, [wave('c')]);
  await act(b, [wave('x', 'hit'), null, { kind: 'wave' }]);
  expect(await seen()).toEqual([]);
  await act(b, [wave('b')]);
  await act(b, [wave('b')]); // sent again after a bad connection
  expect(await seen()).toEqual([{ id: 'b'.repeat(24), from: b.app.save.family!.id, kind: 'wave' }]);
  for (let i = 0; i < 60; i++) await act(b, [{ ...wave('b'), id: String(i).padStart(24, 'q') }]);
  expect(await seen()).toHaveLength(30);
  clock += 4 * 60_000;
  expect(await seen()).toEqual([]);
});

it('asks often only while two are together', async () => {
  const [a, b] = await twoPhones();
  a.family.pulse();
  await settle();
  const count = () => a.asked.filter((path) => path === '/here').length;
  const before = count();
  clock += 2500;
  a.family.pulse();
  await settle();
  expect(count()).toBe(before);
  b.family.arrive(b.family.relatives[0]!);
  await settle();
  clock += 8000;
  a.family.pulse();
  await settle();
  clock += 2500;
  a.family.pulse();
  await settle();
  expect(count()).toBe(before + 2);
});

// --- Bought gifts ---

it('brings a bought gift with a few words, to be kept and put on display', async () => {
  const [a, b] = await twoPhones();
  a.app.update({ coins: 9 });
  choose(a.app, 'more', 'FAMILY', 'VISIT', 'VILLE');
  a.wait(1500);
  a.press('B');
  pick(a.app, 'BUY A GIFT', 'NECKLACE');
  expect(a.app.describe()).toBe('WIN MORE COINS');
  a.press('A');
  pick(a.app, 'WOOL SOCKS', 'THANK YOU!');
  expect(a.app.describe()).toBe('GIFT SENT!');
  expect(a.app.save.coins).toBe(9 - PRESENTS.socks.price);
  a.app.update({ coins: 100 });
  a.press('A');
  a.press('B');
  pick(a.app, 'BUY A GIFT', 'CANDLE');
  expect(a.app.describe()).toBe('AGAIN TOMORROW');
  expect(a.app.save.coins).toBe(100);
  await settle();

  await b.family.sync();
  b.wait(50);
  expect(b.app.describe()).toBe('ÄITI: A GIFT: WOOL SOCKS THANK YOU!');
  const gift = { kind: 'socks', nick: 'ÄITI', day: b.app.today, note: 'thanks' };
  expect(b.app.save.gifts).toEqual([gift]);
  b.wait(9000);
  b.press('B');
  await settle();
  await b.family.sync();
  b.wait(100);
  expect(b.app.save.gifts).toHaveLength(1);
  b.app.home();
  const home = () => { const s = new Screen(); new HomeScene(b.app).draw(s); return s.pixels.join(''); };
  const bare = home();
  choose(b.app, 'more', 'MY PET', 'ALBUM', 'GIFTS');
  expect(b.app.describe()).toContain('WOOL SOCKS, ÄITI');
  expect(b.app.describe()).toContain('THANK YOU!');
  b.press('B');
  expect(b.app.save.shown).toEqual(gift);
  expect(home()).not.toBe(bare);
  expect(parseSave(JSON.stringify({ ...b.app.save, shown: { kind: 'rocket' }, town: 'atlantis', newsSeen: 'x' }))).toMatchObject({ shown: null, town: null, newsSeen: 0 });
});

it('writes every gift short enough for the server', () => {
  for (const present of PRESENT_KINDS) {
    expect(asPresent(present, 'independence').length).toBeLessThanOrEqual(20);
    expect(presentIn(asPresent(present, 'independence'))).toEqual({ present, note: 'independence' });
    expect(presentIn(asPresent(present, null))).toEqual({ present, note: null });
  }
  for (const text of ['p:z:', 'gift:apple', 'thanks', 'p:', '']) expect(presentIn(text)).toBeNull();
});

// --- The family's news ---

it('tells what has happened in the family, but not to others', async () => {
  const [a, b] = await twoPhones();
  const c = phone('OUTO');
  await c.family.join('Outo', null);
  clock += 60_000;
  a.app.recordScore('jump', 10); // the first ever is no record
  await settle();
  clock += 60_000;
  b.app.recordScore('jump', 12);
  await settle();
  clock += 60_000;
  b.family.visit(b.family.relatives[0]!, 'cake');
  await settle();
  clock += 60_000;
  b.app.update({ coins: 50 });
  b.family.present(b.family.relatives[0]!, 'book', 'hug');
  await settle();

  await a.family.readNews();
  expect(a.family.unread).toBe(true);
  a.app.home();
  choose(a.app, 'more', 'FAMILY', 'NEWS');
  a.wait(50);
  expect(a.app.describe()).toBe('NEWS: 10.6. VILLE: BOOK > ÄITI. 10.6. VILLE: CAKE > ÄITI. 10.6. VILLE: JUMP 12. 10.6. VILLE: JOINED THE FAMILY');
  expect(a.family.unread).toBe(false);
  expect(JSON.stringify(a.family.news)).not.toContain('hug'); // the words are for the receiver
  await c.family.readNews();
  expect(c.family.news).toEqual([]);
  // Two weeks later it's history.
  clock += 15 * DAY;
  await a.family.readNews();
  expect(a.family.news).toEqual([]);
});

it('tells of new and grown pets', async () => {
  const [a, b] = await twoPhones();
  const grow = async (pet: Partial<Pet>) => { clock += 1000; b.app.setPet({ ...b.app.pet, ...pet }); await b.family.sync(); };
  await grow({ stage: 'egg', name: '', form: null });
  await grow({ stage: 'baby', name: '' });
  await a.family.readNews();
  expect(a.family.news[0]).toMatchObject({ kind: 'born', what: '' });
  await grow({ name: 'NUPPU' });
  await grow({ stage: 'adult', form: 'good' });
  await a.family.readNews();
  expect(a.family.news.slice(0, 2)).toMatchObject([{ kind: 'adult', what: 'NUPPU' }, { kind: 'born', what: 'NUPPU' }]);
});

// --- The weather ---

const xml = (symbol: string, temperature: string) => [['Temperature', temperature], ['WeatherSymbol3', symbol]].map(([name, value]) => `<BsWfs:Time>2026-12-24T18:00:00Z</BsWfs:Time>
                <BsWfs:ParameterName>${name}</BsWfs:ParameterName>
                <BsWfs:ParameterValue>${value}</BsWfs:ParameterValue>`).join('\n');
const open = (symbol: string, temperature: string) => new Response(xml(symbol, temperature));

it('has the real weather of the chosen town, asked seldom and without telling who asks', async () => {
  const asked: string[] = [];
  env.weather = (async (url: string) => { asked.push(url); return open('52.0', '-4.6'); }) as typeof fetch;
  const { app, weather } = phone('LUNA');
  await weather.update();
  expect([asked.length, app.sky]).toEqual([0, null]); // nobody has asked for it
  choose(app, 'more', 'SETTINGS', 'WEATHER');
  await settle();
  expect(app.save.town).toBe('jyvaskyla');
  expect(app.sky).toMatchObject({ kind: 'snow', temp: -5 });
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatch(/^https:\/\/opendata\.fmi\.fi\/wfs\?.*&place=jyv%C3%A4skyl%C3%A4&starttime=2026-06-1\dT\d\d:00:00Z&/);
  const other = phone('PULLA');
  other.app.update({ town: 'jyvaskyla' });
  await other.weather.update();
  expect(other.app.sky).toMatchObject({ kind: 'snow' });
  await weather.update();
  expect(asked).toHaveLength(1);
  clock += 31 * 60_000;
  await weather.update();
  expect(asked).toHaveLength(2);
  app.update({ town: 'helsinki' });
  expect(app.sky).toBeNull(); // not another town's
  await weather.update();
  expect(asked[2]).toContain('place=helsinki');
  app.update({ town: null });
  expect(app.sky).toBeNull();
});

it('does without the weather when it cannot be had', async () => {
  let asked = 0;
  let answer = async (): Promise<Response> => open('31.0', '3.2');
  env.weather = (() => { asked++; return answer(); }) as typeof fetch;
  const { app, weather } = phone('LUNA');
  app.update({ town: 'tampere' });
  await weather.update();
  expect(app.sky).toMatchObject({ kind: 'rain', temp: 3 });
  for (const broken of [async () => new Response('busy', { status: 429 }), async () => open('NaN', 'NaN'), async () => { throw new TypeError('offline'); }]) {
    answer = broken;
    clock += 40 * 60_000;
    await weather.update();
    expect(app.sky).toMatchObject({ kind: 'rain' }); // the last known, for a while
  }
  expect(asked).toBe(4);
  clock += 4 * 3_600_000;
  await weather.update();
  expect(app.sky).toBeNull();
  const reply = await handle(new Request('https://x.test/weather', { method: 'POST', body: '{"town":"atlantis"}' }), env, clock);
  expect(reply.status).toBe(400);
});

it('knows its weather codes, and draws each kind inside its edges', () => {
  expect([1, 2, 3, 21, 33, 41, 53, 61, 64, 71, 83, 91, 92].map(kindOf)).toEqual(['sun', 'sun', 'cloud', 'rain', 'rain', 'snow', 'snow', 'thunder', 'thunder', 'snow', 'snow', 'fog', 'fog']);
  expect(Object.is(readWeather(xml('1.0', '-0.3'))!.temp, 0)).toBe(true);
  expect([readWeather('busy'), readWeather(xml('0', '5'))]).toEqual([null, null]);
  for (const kind of ['rain', 'snow', 'thunder', 'fog'] as WeatherKind[]) {
    let drawn = 0;
    for (let time = 0; time < 6000; time += 70) {
      const s = new Screen();
      drawFall(s, kind, time, 20, 70, 30, 60);
      s.pixels.forEach((on, i) => { if (on) { drawn++; expect([i % 96 >= 20 && i % 96 < 74, Math.floor(i / 96) >= 30 && Math.floor(i / 96) < 60]).toEqual([true, true]); } });
    }
    expect(drawn).toBeGreaterThan(100);
  }
});

// --- The quick menu ---

it('offers on B what the pet needs', () => {
  const rows = (pet: Partial<Pet>) => {
    const { app } = phone('LUNA', pet);
    app.press('B');
    const seen: string[] = [];
    for (;;) {
      const row = app.describe().replace('QUICK MENU menu: ', '');
      if (seen.includes(row)) return seen;
      seen.push(row);
      app.draw(new Screen());
      app.press('A');
    }
  };
  expect(rows({})).toEqual(['PLAY A GAME', 'GO OUTSIDE']);
  expect(rows({ sick: true, poops: 2, hunger: 20, energy: 10 })).toEqual(['GIVE MEDICINE', 'CLEAN UP', 'FEED', 'PUT TO BED', 'PLAY A GAME', 'GO OUTSIDE']);
  const { app } = phone('LUNA', { hunger: 20 });
  app.press('B');
  pick(app, 'FEED');
  expect(app.describe()).toBe('FEED menu: MEAL');
});
