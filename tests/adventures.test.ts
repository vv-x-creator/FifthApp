import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { scoreOf, tuneOfDay, TUNES, type TuneName } from '../src/app/music';
import { fromCode, newSave, nextGeneration, parseSave, remember, toCode, type Save } from '../src/app/save';
import { TreeScene } from '../src/app/tree';
import { TRIP_MS } from '../src/app/trip';
import { BOOK_ITEMS, nextSouvenir, pageOf, PLACES, SOUVENIRS } from '../src/book';
import { Screen } from '../src/display/screen';
import { drawYardFeast } from '../src/display/yard-view';
import { cardOf, FamilyClient } from '../src/family/client';
import { cupGames, weekOf } from '../src/family/protocol';
import { HideScene } from '../src/family/yard-game';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { makeRng } from '../src/sim/rng';
import { choose, pick } from './menu';

const NOON = new Date(2026, 5, 10, 12).getTime(); // no tournament, no feast
const DAY = 86_400_000;
const HOUR = 3_600_000;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => { setLanguage('fi'); vi.restoreAllMocks(); });

function phone(name: string, changes: Partial<Save> = {}, pet: Partial<Pet> = {}) {
  const save: Save = { ...newSave(clock, 'en'), surprise: { day: 1e6, feted: 99 }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher'], ...changes };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...pet };
  save.daily = { day: Math.floor(NOON / DAY), tasks: [], done: [] };
  const files = new Map<string, string>();
  const app = new App({ save, now: () => clock, persist: (s) => { files.set('save', JSON.stringify(s)); }, beep: () => {}, hourOf: () => 12 });
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const net = { up: true };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, net, wait, press, saved: () => parseSave(files.get('save')!)! };
}
type Phone = ReturnType<typeof phone>;
const settle = () => new Promise((done) => setTimeout(done, 20));
const bothSync = async (...phones: Phone[]) => { await settle(); for (const p of [...phones, ...phones]) await p.family.sync(); };
async function twoPhones(a = phone('LUNA'), b = phone('PULLA', {}, { form: 'wild' as never })): Promise<[Phone, Phone]> {
  if (b.app.pet.form as string === 'wild') b.app.setPet({ ...b.app.pet, form: 'round' });
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b];
}

// --- Trips ---

it('goes on a trip, writes home, and comes back with a souvenir', () => {
  const a = phone('LUNA');
  choose(a.app, 'more', 'HOME', 'TRIP', 'THE ISLANDS');
  expect(a.app.describe()).toContain('BACK IN 3 HOURS');
  a.press('B');
  expect(a.app.save).toMatchObject({ holiday: NOON, trip: { to: 'islands', until: NOON + TRIP_MS, card: false } });
  expect(cardOf(a.app.save).away).toBe(true);
  a.wait(3000);
  expect(a.app.describe()).toContain('THE ISLANDS. HOME IN 3 H 0 MIN');
  const before = a.app.pet;
  clock += TRIP_MS / 2 + 1;
  a.wait(100);
  expect(a.app.describe()).toBe('THE ISLANDS: GREETINGS FROM HERE! LUNA');
  a.wait(700);
  a.press('B');
  expect(a.saved().trip!.card).toBe(true);
  expect(a.app.describe()).toContain('HOME IN 1 H 30 MIN');
  clock += TRIP_MS;
  a.wait(100);
  expect(a.app.save).toMatchObject({ holiday: null, trip: null });
  // No time has passed for it.
  expect(a.app.pet.hunger).toBeCloseTo(before.hunger, 0);
  expect(a.app.pet.ageMinutes).toBeCloseTo(before.ageMinutes, 0);
  expect(a.app.pet.happy).toBeGreaterThan(before.happy);
  const [item] = Object.keys(a.app.save.book);
  expect(SOUVENIRS.islands).toContain(item);
  a.wait(10_000);
  expect(a.app.describe()).toContain('LUNA');
  choose(a.app, 'more', 'HOME', 'TRIP');
  expect(a.app.describe()).toBe('NEW TRIP TOMORROW');
});

it('comes home when the app is opened the next day, and early only when asked twice', () => {
  const a = phone('LUNA');
  a.app.startTrip('city');
  a.app.home();
  a.press('B');
  a.wait(4500);
  a.press('B');
  expect(a.app.onHoliday).toBe(true);
  a.press('B');
  expect(a.app.save).toMatchObject({ holiday: null, trip: null, book: {} });
  clock += DAY;
  a.wait(5000);
  const b = phone('PULLA', { holiday: clock - DAY, trip: { to: 'lapland', until: clock - HOUR, card: false } });
  b.app.home();
  b.wait(100);
  expect(b.app.save.trip).toBeNull();
  expect(Object.keys(b.app.save.book)).toHaveLength(1);
});

it('stays home when it is ill, asleep or an egg', () => {
  for (const [pet, text] of [[{ sick: true }, 'TOO SICK'], [{ sleep: 'night' }, 'ASLEEP'], [{ stage: 'egg', form: null, ageMinutes: 0 }, 'STILL AN EGG']] as const) {
    const a = phone('LUNA', {}, pet as Partial<Pet>);
    try { choose(a.app, 'more', 'HOME', 'TRIP'); } catch { /* the menu itself may refuse */ }
    expect(a.app.save.trip, text).toBeNull();
  }
});

it('brings something new as long as there is anything', () => {
  const rng = makeRng(3);
  for (const place of PLACES) {
    const book: Record<string, number> = {};
    for (let i = 0; i < 4; i++) { const item = nextSouvenir(rng, place, book); expect(book[item]).toBeUndefined(); book[item] = 1; }
    expect(SOUVENIRS[place]).toContain(nextSouvenir(rng, place, book));
  }
  expect(BOOK_ITEMS.filter((item) => pageOf(item) === 'trips')).toHaveLength(12);
});

it('keeps trips, eggs and music in the save, and mends what is broken', () => {
  const nest = { name: 'PULLA', nick: 'VILLE', form: 'round' as const, traits: [] };
  const { pet } = phone('LUNA').app;
  const save = { ...newSave(NOON), pet, holiday: NOON, trip: { to: 'city' as const, until: NOON + 5, card: true }, tripped: 9, egg: { asked: ['member-0001'], nest }, parent: { name: '', nick: 'ÄITI' }, cups: { told: 5, seen: 4 }, music: false };
  expect(parseSave(JSON.stringify(save))).toEqual(save);
  expect(fromCode(toCode(save))).toEqual(save);
  const broken = parseSave(JSON.stringify({ ...save, trip: { to: 'moon', until: 5 }, tripped: 'x', egg: { asked: [5, null], nest: { ...nest, form: 'dragon' } }, parent: { nick: 7 }, cups: 3, music: 'loud' }))!;
  expect(broken).toMatchObject({ trip: null, tripped: 0, egg: { asked: [], nest: null }, parent: null, cups: { told: 0, seen: 0 }, music: true });
  // A trip without being away makes no sense.
  expect(parseSave(JSON.stringify({ ...save, holiday: null }))!.trip).toBeNull();
});

// --- Friends ---

it('makes friends who can visit and write, without a family of their own', async () => {
  const [a, c] = [phone('LUNA'), phone('KISU')];
  await a.family.join('Äiti', null);
  const made = await a.family.friendCode() as { code: string };
  expect(await c.family.joinFriend('Noora', 'AAAAABBBBB')).toBe('bad-friend-code');
  expect(c.app.save.family).toBeNull();
  expect(await c.family.joinFriend('Noora', made.code)).toBeNull();
  await bothSync(a, c);
  expect([a.family.friends.length, a.family.relatives.length, c.family.company.length]).toEqual([1, 0, 1]);
  a.wait(100);
  expect(a.app.describe()).toContain('NOORA');
  a.wait(3000);
  a.press('C');
  a.wait(200);
  choose(a.app, 'more', 'FAMILY', 'VISIT', 'NOORA');
  expect(a.app.describe()).toContain('NOORA');
  expect(await a.family.unfriend(a.family.friends[0]!.id)).toBeNull();
  await c.family.sync();
  expect(c.family.company).toEqual([]);
});

// --- Watering ---

it('waters a relative\'s plant for a day it went without, once a day', async () => {
  const today = Math.floor((NOON - new Date(NOON).getTimezoneOffset() * 60_000) / DAY);
  const [a, b] = await twoPhones();
  const day = b.app.today;
  expect(Math.abs(day - today)).toBeLessThanOrEqual(1);
  const seed = (await import('../src/app/save')).SEEDS[0]!;
  b.app.update({ patch: { ...(b.app.save.patch ?? {}), seed, growth: 1, day: day - 3 } as never });
  await bothSync(b, a);
  choose(a.app, 'more', 'FAMILY', 'SHARED YARD');
  while (!a.app.describe().includes('VILLE')) a.press('A');
  a.press('B');
  pick(a.app, 'WATER THE PLANT');
  a.wait(500);
  expect(a.family.thirsty(a.family.relatives[0]!)).toBeNull();
  await bothSync(a, b);
  b.wait(100);
  expect(b.app.describe()).toContain('WATERED YOUR PLANT!');
  // Counts for yesterday, so there's still today's watering to do oneself.
  expect(b.app.save.patch).toMatchObject({ growth: 2, day: day - 1 });
  b.wait(2500);
  b.press('B');
  b.wait(500);
  expect(b.app.describe()).not.toContain('WATERED');
});

it('only thanks for water that comes too late', async () => {
  const [a, b] = await twoPhones();
  const [seed, other] = (await import('../src/app/save')).SEEDS;
  const day = b.app.today;
  b.app.update({ patch: { seed, growth: 1, day: day - 1 } as never });
  await bothSync(b, a);
  a.family.water(a.family.relatives[0]!);
  b.app.update({ patch: { seed: other, growth: 0, day: day - 1 } as never });
  await bothSync(a, b);
  b.wait(100);
  expect(b.app.describe()).toContain('WATERED');
  expect(b.app.save.patch).toMatchObject({ seed: other, growth: 0 });
});

// --- An egg together ---

const friends = (p: Phone) => {
  const other = p.family.relatives[0]!;
  p.app.update({ family: { ...p.app.save.family!, friends: { [other.id]: 100 } as never } });
};

it('shares an egg that takes after both pets, once both agree', async () => {
  const [a, b] = await twoPhones();
  vi.spyOn(a.family, 'bondWith').mockReturnValue(2);
  const [ville] = a.family.relatives;
  expect(a.family.canShareEgg(ville!)).toBe(true);
  a.family.askForEgg(ville!);
  await bothSync(a, b);
  b.wait(700);
  expect(b.app.describe()).toContain('AN EGG TOGETHER?');
  // Closing the app doesn't lose the question.
  b.app.home();
  b.wait(700);
  expect(b.app.describe()).toContain('AN EGG TOGETHER?');
  b.press('B');
  expect(b.app.describe()).toContain('YOU WILL SHARE AN EGG!');
  expect(b.app.save.egg.nest).toMatchObject({ name: 'LUNA', nick: 'ÄITI', form: 'good' });
  await bothSync(b, a);
  a.wait(100);
  expect(a.app.describe()).toContain('YOU WILL SHARE AN EGG!');
  expect(a.saved().egg).toMatchObject({ asked: [], nest: { name: 'PULLA', nick: 'VILLE' } });
  expect(a.family.canShareEgg(ville!)).toBe(false);
  // The next one takes after both, and remembers them.
  const dead = { ...a.app.save, pet: { ...a.app.pet, stage: 'dead' as const, causeOfDeath: 'age' as const } };
  const next = nextGeneration(dead, clock);
  expect(next.pet.traits).toHaveLength(2);
  expect(next).toMatchObject({ parent: { name: 'PULLA', nick: 'VILLE' }, egg: { asked: [], nest: null } });
  // Its own life, as the app would end it.
  const second = phone('X', { ...next, language: 'en' }, { stage: 'dead', causeOfDeath: 'age' });
  second.app.go(new TreeScene(second.app, () => {}));
  const ended = remember(second.app.save);
  const later = nextGeneration(ended, clock);
  expect(later.parent).toBeNull();
  expect(later.past.some((p) => p.other?.nick === 'VILLE')).toBe(true);
  expect(parseSave(JSON.stringify(later))!.past).toEqual(later.past);
  // The family tree tells of both.
  const c = phone('X');
  c.app.update({ past: later.past, parent: { name: '', nick: 'ÄITI' }, egg: { asked: [], nest: { name: 'PULLA', nick: 'VILLE', form: 'round', traits: [] } } });
  const tree = new TreeScene(c.app, () => {});
  tree.draw(new Screen());
  expect(tree.describe()).toContain('+ PULLA');
});

it('takes no for an answer, and nobody can promise an egg unasked', async () => {
  const [a, b] = await twoPhones();
  friends(a);
  a.family.askForEgg(a.family.relatives[0]!);
  await bothSync(a, b);
  b.wait(700);
  b.press('C');
  expect(b.app.save.egg.nest).toBeNull();
  await bothSync(b, a);
  a.wait(100);
  expect(a.app.describe()).toContain('STILL BEST FRIENDS!');
  a.wait(1000);
  a.press('B');
  b.family.answerEgg(b.family.relatives[0]!, true);
  await bothSync(b, a);
  a.wait(500);
  expect(a.app.save.egg.nest).toBeNull();
});

// --- The tournament ---

it('announces a tournament, counts one\'s own games at once, and celebrates the winner once', async () => {
  clock = new Date(2026, 5, 2, 12).getTime();
  const [a, b] = await twoPhones();
  a.wait(100);
  expect(a.app.describe()).toContain('TOURNAMENT TIME!');
  a.wait(600);
  a.press('B');
  expect(a.app.describe()).toMatch(/^TOURNAMENT menu: /);
  a.press('B');
  a.press('CCC');
  a.wait(500);
  expect(a.app.describe()).not.toContain('TOURNAMENT TIME!');
  const [game] = cupGames(weekOf(clock));
  a.net.up = false;
  a.app.recordScore(game!, 12, true);
  expect(a.family.cup).toMatchObject({ running: true, rows: [{ mine: true, points: 5 }] });
  a.net.up = true;
  b.app.recordScore(game!, 5, true);
  await bothSync(a, b);
  expect(b.family.cup!.rows.map((r) => r.points)).toEqual([5, 3]);
  expect(a.family.nextCup()).toBeNull();
  clock += 7 * DAY;
  for (const p of [a, b]) p.app.setPet({ ...p.app.pet, lastTick: clock, hunger: 90, happy: 50, health: 100, sick: false, sleep: 'awake' });
  await bothSync(a, b);
  expect(a.family.nextCup()!.winners).toEqual([a.app.save.family!.id]);
  const coins = [a.app.save.coins, b.app.save.coins];
  for (const [p, text, more] of [[a, 'YOU WON THE TROPHY!', 30], [b, 'ÄITI WON!', 10]] as const) {
    p.app.home();
    for (let i = 0; i < 40 && !p.app.describe().includes(text); i++) { p.wait(1500); if (!p.app.describe().includes(text)) p.press('C'); }
    expect(p.app.describe()).toContain(text);
    expect(p.app.save.coins).toBeGreaterThanOrEqual(coins[p === a ? 0 : 1]! + more);
    p.wait(1200);
    p.press('B');
    expect(p.family.nextCup()).toBeNull();
  }
});

// --- Playing in the yard ---

it('plays hide and seek with a relative, and is glad once a day', async () => {
  const [a] = await twoPhones();
  const member = a.family.relatives[0]!;
  const play = (right: boolean) => {
    const scene = new HideScene(a.app, a.family, member, () => a.app.home(), makeRng(4));
    a.app.go(scene);
    scene.press('A'); // too early does no harm
    for (let i = 0; i < 2000 && !scene.describe().includes('GOT'); i++) {
      scene.tick(50);
      scene.draw(new Screen());
      const spot = /\. ([ABC])$/.exec(scene.describe())?.[1];
      if (spot) scene.press((right ? spot : spot === 'A' ? 'B' : 'A') as Button);
    }
    return scene.describe();
  };
  const before = a.app.pet.happy;
  expect(play(true)).toContain('GOT 10 OF 10');
  const after = a.app.pet.happy;
  expect(after).toBeGreaterThan(before);
  expect(play(false)).toContain('GOT 0 OF 10');
  expect(a.app.pet.happy).toBe(after);
  const idle = new HideScene(a.app, a.family, member, () => a.app.home(), makeRng(4));
  for (let i = 0; i < 2000; i++) idle.tick(50);
  expect(idle.describe()).toContain('GOT 0 OF 10');
});

it('decorates the yard for every feast', () => {
  const seen = new Set<string>();
  const all = ['valentine', 'shrove', 'easter', 'vappu', 'mothers', 'midsummer', 'crayfish', 'halloween', 'fathers', 'independence', 'newyear', 'christmas'] as const;
  for (const feast of all) {
    const s = new Screen();
    drawYardFeast(s, feast, 40, 74, 1000);
    seen.add(s.pixels.join(''));
  }
  expect(seen.size).toBe(all.length);
});

// --- Music ---

it('has a well-formed melody for everything', () => {
  for (const name of Object.keys(TUNES) as TuneName[]) {
    const notes = scoreOf(name);
    expect(notes.length).toBeGreaterThan(10);
    for (const [frequency, ms] of notes) {
      expect(frequency === 0 || (frequency > 180 && frequency < 1100), name).toBe(true);
      expect(ms).toBeGreaterThan(50);
    }
  }
  expect(scoreOf('joy')[0]![0]).toBeCloseTo(659.3, 0);
  expect([tuneOfDay(null, false), tuneOfDay(null, true), tuneOfDay('vappu', false), tuneOfDay('newyear', true)]).toEqual(['home', 'christmas', 'feast', 'joy']);
});

it('is quiet when the pet sleeps, is ill, or the player wants it so', () => {
  const a = phone('LUNA');
  expect(a.app.tune).toBe('home');
  choose(a.app, 'more', 'SETTINGS');
  expect(a.app.tune).toBe('home'); // goes on in menus
  pick(a.app, 'MUSIC');
  expect(a.app.tune).toBeNull();
  pick(a.app, 'MUSIC', 'SOUND');
  expect(a.app.tune).toBeNull();
  pick(a.app, 'SOUND');
  a.app.home();
  expect(a.app.tune).toBe('home');
  for (const pet of [{ sick: true }, { sleep: 'night' }] as const) {
    const b = phone('X', {}, pet as Partial<Pet>);
    expect(b.app.tune).toBeNull();
  }
});
