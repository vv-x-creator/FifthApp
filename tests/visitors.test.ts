import { afterEach, beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { GiftsScene } from '../src/app/gifts';
import { fromCode, newSave, parseSave, toCode, type Save } from '../src/app/save';
import { HomeScene } from '../src/app/scenes';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import { MAX_GIFTS } from '../src/gifts';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { choose, pick } from './menu';

const NOON = new Date(2026, 5, 10, 12).getTime();
const DAY = 86_400_000;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

function phone(name: string, pet: Partial<Pet> = {}) {
  const save = { ...newSave(clock, 'en'), contests: { told: 1e6, seen: 1e6 }, surprise: { day: 1e6, feted: 99 }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher', 'scarf'] as Save['outfits'] };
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
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, asked, net, wait, press };
}
const settle = () => new Promise((done) => setTimeout(done, 60));
async function twoPhones() {
  const [a, b] = [phone('LUNA'), phone('PULLA')];
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b] as const;
}

it('shows a visitor at home while they are there, and brings the gift at once', async () => {
  const [a, b] = await twoPhones();
  await a.family.beat();
  expect(a.family.visitors).toEqual([]);
  choose(b.app, 'more', 'FAMILY', 'VISIT', 'ÄITI');
  await settle();
  await a.family.beat();
  a.wait(50);
  expect(a.app.describe()).toBe('VILLE IS HERE');
  a.wait(1700);
  expect(a.app.describe()).toBe('Your adult LUNA is fine. VILLE IS HERE.');
  // Told only once.
  a.app.home();
  a.wait(100);
  expect(a.app.describe()).toContain('Your adult LUNA');
  // The visitor makes a difference on the screen.
  const home = (p: typeof a) => { const s = new Screen(); new HomeScene(p.app).draw(s); return s.pixels.join(''); };
  clock += 1600;
  const withGuest = home(a);

  b.press('B');
  pick(b.app, 'BRING WHAT?', 'FLOWER');
  await settle();
  await a.family.beat();
  a.wait(100);
  expect(a.app.describe()).toBe('VILLE: BROUGHT A FLOWER');
  expect(a.app.save.gifts).toEqual([{ kind: 'flower', nick: 'VILLE', day: a.app.today }]);
  a.wait(8000);
  a.press('B');
  // Leaves a while after its player does.
  clock += 3 * 60_000;
  await a.family.beat();
  expect(a.family.visitors).toEqual([]);
  expect(home(a)).not.toBe(withGuest);
  // And is announced again the next time.
  b.family.arrive(b.family.relatives[0]!);
  await settle();
  await a.family.beat();
  expect(a.family.nextArrival()?.nick).toBe('VILLE');
});

it('asks lightly: mail is fetched once, and nobody without company asks at all', async () => {
  const [a, b] = await twoPhones();
  b.family.visit(b.family.relatives[0]!, 'cake');
  await settle();
  a.asked.length = 0;
  for (let i = 0; i < 4; i++) await a.family.beat();
  expect(a.asked.filter((path) => path === '/sync')).toHaveLength(1);
  const alone = phone('X');
  await alone.family.beat();
  await alone.family.join('Yksin', null);
  await alone.family.beat();
  expect(alone.asked).not.toContain('/here');
});

it('forgets visitors when the connection breaks, and strangers never show', async () => {
  const [a, b] = await twoPhones();
  const c = phone('KISU');
  await c.family.join('Noora', null);
  const host = b.family.relatives[0]!;
  await (c.family as unknown as { post(path: string, body: object, token: string): Promise<unknown> }).post('/here', { host: host.id }, c.app.save.family!.token);
  await a.family.beat();
  expect(a.family.visitors).toEqual([]);
  b.family.arrive(host);
  await settle();
  await a.family.beat();
  expect(a.family.visitors).toHaveLength(1);
  a.net.up = false;
  clock += 40_000;
  await a.family.beat();
  expect(a.family.visitors).toEqual([]);
  a.net.up = true;
  await a.family.beat();
  expect(a.family.visitors).toHaveLength(1);
  await b.family.leave();
  await a.family.beat();
  expect(a.family.visitors).toEqual([]);
});

it('moves a visitor from one home to the next', async () => {
  const [a, b] = await twoPhones();
  const c = phone('KISU');
  await c.family.join('Noora', a.family.code);
  await b.family.sync();
  const [äiti, noora] = [b.family.relatives.find((m) => m.nick === 'ÄITI')!, b.family.relatives.find((m) => m.nick === 'NOORA')!];
  b.family.arrive(äiti);
  await settle();
  b.family.arrive(noora);
  await settle();
  await a.family.beat();
  await c.family.beat();
  expect([a.family.visitors.length, c.family.visitors.length]).toEqual([0, 1]);
});

it('keeps gifts on a shelf', () => {
  const { app } = phone('LUNA');
  const empty = new GiftsScene(app, () => app.home());
  empty.draw(new Screen());
  expect(empty.describe()).toContain('NO GIFTS YET.');
  const gifts = Array.from({ length: 20 }, (_, i) => ({ kind: (['flower', 'cake', 'ball'] as const)[i % 3]!, nick: `V${i}`, day: 20_600 }));
  app.update({ gifts });
  choose(app, 'more', 'MY PET', 'ALBUM', 'GIFTS');
  expect(app.describe()).toMatch(/^GIFTS 1\/20: FLOWER, V0, \d+\.\d+\.2026/);
  for (let i = 0; i < 19; i++) app.press('A');
  expect(app.describe()).toContain('GIFTS 20/20: CAKE, V19');
  app.draw(new Screen());
  // On display at home, and back again.
  app.press('B');
  expect(app.save.shown).toEqual(gifts[19]);
  expect(app.describe()).toContain('B AWAY');
  expect(fromCode(toCode(app.save))!.shown).toEqual(gifts[19]);
  app.press('B');
  expect(app.save.shown).toBeNull();
  app.press('A');
  expect(app.describe()).toContain('1/20');
  expect(fromCode(toCode(app.save))!.gifts).toEqual(gifts);
  const mended = parseSave(JSON.stringify({ ...app.save, gifts: [null, { kind: 'rocket', nick: 'X', day: 1 }, ...gifts, ...gifts, ...gifts, ...gifts] }))!;
  expect(mended.gifts).toHaveLength(MAX_GIFTS);
  expect(parseSave(JSON.stringify({ ...app.save, gifts: undefined }))!.gifts).toEqual([]);
});
