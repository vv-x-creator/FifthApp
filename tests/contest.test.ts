import { afterEach, beforeEach, expect, it } from 'vitest';
import { deliver } from '../server/notify';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { packArt } from '../src/art';
import { App } from '../src/app/app';
import { newSave, parseSave, type Save } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import { cupGames, isBirthday, isCupWeek, nextBirthday, THEMES, themeOf, weekEnd, weekOf } from '../src/family/protocol';
import type { Purpose, Sender } from '../src/family/wall-window';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { choose, pick } from './menu';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A Wednesday. */
const NOON = new Date(2027, 1, 10, 12).getTime();
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

function phone(name: string, changes: Partial<Save> = {}, pet: Partial<Pet> = {}) {
  const week = weekOf(clock);
  const save: Save = { ...newSave(clock, 'en'), surprise: { day: 1e6, feted: 99 }, introduced: true, cups: { told: 1e6, seen: 1e6 }, weekends: { told: week, won: [] }, contests: { told: week, seen: 0 }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher', 'scarf'] as Save['outfits'], ...changes };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...pet };
  save.daily = { day: Math.floor(clock / DAY), tasks: [], done: [] };
  const windows: { draw: Sender | null; purpose: Purpose | null; birthday: number } = { draw: null, purpose: null, birthday: 0 };
  const app = new App({ openDraw: (purpose, send) => { windows.purpose = purpose; windows.draw = send; }, openBirthday: () => { windows.birthday++; }, save, now: () => clock, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const files = new Map<string, string>();
  const send = (async (url: string, options: RequestInit) => handle(new Request(url, options), env, clock)) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', { getItem: (k) => files.get(k) ?? null, setItem: (k, v) => void files.set(k, v) }, 'view', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  /** Makes the pet fit again after a jump in time. */
  const refresh = () => { app.setPet({ ...app.pet, stage: 'adult', ageMinutes: 5 * 1440, happy: 60, hunger: 90, energy: 90, poops: 0, sick: false, sleep: 'awake', lastTick: clock }); app.update({ daily: { day: Math.floor(clock / DAY), tasks: [], done: [] } }); app.home(); };
  return { app, family, windows, wait, press, refresh };
}
type Phone = ReturnType<typeof phone>;
const settle = () => new Promise((done) => setTimeout(done, 60));
async function phones(...all: Phone[]) {
  expect(await all[0]!.family.join('Äiti', null)).toBeNull();
  for (const [i, p] of all.slice(1).entries()) expect(await p.family.join(['Ville', 'Mummo'][i]!, all[0]!.family.code)).toBeNull();
  for (const p of all) await p.family.sync();
}
const art = (n: number) => packArt(Array.from({ length: 1024 }, (_, i) => i % 32 === n || i < 64));
const ask = async (p: Phone, path: string, body: object) => {
  const reply = await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { Authorization: `Bearer ${p.app.save.family!.token}` } }), env, clock);
  return await reply.json() as { view?: { frame?: { member: string; art: string }; members: { birthday?: string }[]; friends?: object[] }; error?: string };
};
const enter = async (p: Phone, n: number) => {
  p.app.home();
  choose(p.app, 'more', 'FAMILY', 'GOALS', 'DRAWING CONTEST');
  p.press('B');
  expect(p.windows.purpose).toBe('contest');
  expect(await p.windows.draw!(art(n))).toBeNull();
  await settle();
  p.wait(3000); // until the notice is gone
};

it('has a subject for every week, which follows the seasons', () => {
  const at = (...date: [number, number, number]) => themeOf(weekOf(new Date(...date, 12).getTime()));
  expect(at(2026, 11, 24)).toBe(51); // the Christmas tree
  expect(at(2026, 11, 31)).toBe(52); // fireworks
  expect(at(2027, 0, 3)).toBe(52); // the same week still
  expect(at(2027, 0, 4)).toBe(0);
  for (let year = 2026; year < 2060; year++) for (const [month, day, theme] of [[11, 6, 48], [5, 20, 24]] as const) expect(Math.abs(at(year, month, day) - theme)).toBeLessThanOrEqual(1);
  for (let week = weekOf(NOON); week < weekOf(NOON) + 2000; week++) {
    expect(themeOf(week)).toBeGreaterThanOrEqual(0);
    expect(themeOf(week)).toBeLessThan(THEMES);
    expect(themeOf(week)).not.toBe(themeOf(week + 1));
  }
});

it('frames the drawing with the most hearts for a week', async () => {
  const [a, b, c] = [phone('LUNA'), phone('PULLA'), phone('NALLE')];
  await phones(a, b, c);
  await enter(a, 1);
  expect(a.app.describe()).toMatch(/^DRAWING CONTEST: THIS WEEK DRAW: GRANNY'S CAT\. 1 DRAWING, 5 DAYS LEFT/);
  await enter(b, 2);
  // Second thoughts: the new one replaces the old one in the contest, but both stay on the wall.
  await enter(b, 3);
  await c.family.readWall();
  expect(c.family.wall).toHaveLength(3);
  expect(c.family.wall.filter((p) => p.contest)).toHaveLength(2);
  c.app.home();
  choose(c.app, 'more', 'FAMILY', 'GOALS', 'DRAWING CONTEST');
  await settle();
  for (let i = 0; i < 2; i++) {
    c.press('A');
    if (c.app.describe().includes('VILLE')) { c.press('B'); await settle(); expect(c.app.describe()).toBe('HEART GIVEN!'); c.press('C'); expect(c.app.describe()).toContain('<3 1'); }
  }
  // Nothing is framed before the week is over.
  await a.family.sync();
  expect(a.family.frame).toBeNull();
  const coins = b.app.save.coins;
  clock = weekEnd(weekOf(NOON)) + 10 * HOUR;
  for (const p of [a, b, c]) { p.refresh(); await p.family.sync(); }
  expect(a.family.frame).toMatchObject({ art: art(3), member: { nick: 'VILLE' } });
  a.wait(1500);
  expect(a.app.describe()).toBe('DRAWING CONTEST: VILLE WON THE CONTEST! B CONTEST  C CLOSE');
  b.wait(1500);
  expect(b.app.describe()).toBe('DRAWING CONTEST: YOUR DRAWING WON! +20 COINS B CONTEST  C CLOSE');
  expect(b.app.save.coins).toBe(coins + 20);
  // Only once, and then the next subject is told of.
  b.press('C');
  b.wait(200);
  expect(b.app.describe()).toContain('A NEW THING TO DRAW!');
  b.wait(500);
  expect(b.app.save.coins).toBe(coins + 20);
  // Hearts given later change nothing.
  const late = a.family.wall.find((p) => p.contest && a.family.isMe(p.from))!;
  await b.family.heart(late, true); await c.family.heart(late, true);
  await c.family.sync();
  expect(c.family.frame!.member.nick).toBe('VILLE');
  // A week later it's gone.
  clock += 7 * DAY;
  await c.family.sync();
  expect(c.family.frame).toBeNull();
});

it('takes a winner down if its maker removes it or leaves, and frames nothing without hearts', async () => {
  const [a, b] = [phone('LUNA'), phone('PULLA')];
  await phones(a, b);
  await enter(a, 1);
  await enter(b, 2);
  await a.family.readWall();
  const mine = a.family.wall.find((p) => a.family.isMe(p.from))!;
  await b.family.heart(mine, true);
  clock = weekEnd(weekOf(NOON)) + HOUR;
  await b.family.sync();
  expect(b.family.frame!.art).toBe(art(1));
  // Nobody else can take it down.
  await b.family.offWall(mine);
  await b.family.sync();
  expect(b.family.frame).not.toBeNull();
  await a.family.offWall(mine);
  await b.family.sync();
  expect(b.family.frame).toBeNull();
  expect((await env.DB.prepare('SELECT * FROM contest').all()).results).toHaveLength(1);
  await b.family.leave();
  expect((await env.DB.prepare('SELECT * FROM contest').all()).results).toHaveLength(0);
});

it('takes no other weeks, no writing, and forgets old contests', async () => {
  const [a, b] = [phone('LUNA'), phone('PULLA')];
  await phones(a, b);
  const rows = async () => (await env.DB.prepare('SELECT * FROM contest').all()).results.length;
  const week = weekOf(clock);
  for (const [i, contest] of [week - 1, week + 1, 'x', null, { a: 1 }].entries()) await ask(a, '/wall', { post: { id: `drawing-000${i}`, kind: 'art', body: art(i) }, contest });
  await ask(a, '/wall', { post: { id: 'writing-0001', kind: 'text', body: 'HEI' }, contest: week });
  expect(await rows()).toBe(0);
  await ask(a, '/wall', { post: { id: 'drawing-0009', kind: 'art', body: art(9) }, contest: week });
  // Nor can anyone enter somebody else's drawing.
  await ask(b, '/wall', { post: { id: 'drawing-0009', kind: 'art', body: art(9) }, contest: week });
  expect(await rows()).toBe(1);
  await deliver(env, Math.floor(clock / HOUR) * HOUR + 40 * DAY + 30 * 60_000).catch(() => {});
  for (let m = 0; m < 60 && await rows(); m++) await deliver(env, clock + 45 * DAY + m * 60_000);
  expect(await rows()).toBe(0);
});

// --- Birthdays ---------------------------------------------------------------

it('knows when the next birthday is', () => {
  const on = (text: string, ...date: [number, number, number]) => new Date(nextBirthday(text, Date.UTC(...date, 13))).toISOString().slice(0, 10);
  expect(on('03-12', 2027, 1, 10)).toBe('2027-03-12');
  expect(on('02-10', 2027, 1, 10)).toBe('2027-02-10');
  expect(on('02-09', 2027, 1, 10)).toBe('2028-02-09');
  expect(on('02-29', 2027, 1, 10)).toBe('2027-02-28');
  expect(on('02-29', 2028, 1, 10)).toBe('2028-02-29');
  for (const good of ['01-01', '02-29', '12-31', '06-30']) expect(isBirthday(good)).toBe(true);
  for (const bad of ['00-10', '13-01', '02-30', '06-31', '01-00', '1-1', '1990-01-01', '01-01-90', null, 5, {}]) expect(isBirthday(bad)).toBe(false);
});

it("throws a party on the player's own birthday, once a year", async () => {
  const a = phone('LUNA', { birthday: '02-10' });
  const { coins } = a.app.save;
  a.wait(1500);
  expect(a.app.describe()).toBe('HAPPY BIRTHDAY! LUNA ANY BUTTON: BLOW');
  a.press('B');
  expect(a.app.save.coins).toBe(coins + 30);
  expect(a.app.save.photos.at(-1)!.kind).toBe('feast');
  a.wait(2000);
  a.press('B');
  a.wait(500);
  expect(a.app.scene.constructor.name).toBe('HomeScene');
  // Not even with another day the same year.
  clock += DAY;
  a.refresh();
  a.app.update({ birthday: '02-11' });
  a.wait(500);
  expect(a.app.scene.constructor.name).toBe('HomeScene');
  clock = new Date(2028, 1, 11, 12).getTime();
  a.refresh();
  a.wait(500);
  expect(a.app.scene.constructor.name).not.toBe('HomeScene');
});

it('tells relatives, but not friends, and lets them send their wishes', async () => {
  const [a, b, friend] = [phone('LUNA'), phone('PULLA'), phone('KAVERI')];
  await phones(a, b);
  await friend.family.join('Kaveri', null);
  const code = await a.family.friendCode();
  expect(await friend.family.befriend((code as { code: string }).code)).toBeNull();
  a.app.update({ birthday: '02-10' });
  for (const p of [a, b, friend]) await p.family.sync();
  expect(b.family.relatives[0]!.birthday).toBe('02-10');
  expect(JSON.stringify(friend.family.view)).not.toContain('02-10');
  b.wait(1500);
  expect(b.app.describe()).toBe('ÄITI HAS A BIRTHDAY TODAY! B WISH WELL  C CLOSE');
  b.press('B');
  pick(b.app, 'SEND A CARD');
  await settle();
  expect(b.app.describe()).toBe('CARD SENT!');
  a.app.update({ feasts: { me: 2027 } });
  await a.family.sync();
  a.wait(700);
  const seen = [a.app.describe()];
  for (let i = 0; i < 6; i++) { a.press('C'); a.wait(800); seen.push(a.app.describe()); }
  expect(seen.join('|')).toContain('VILLE: HAPPY BIRTHDAY!');
  // The list tells whose turn is next, and one can change one's mind.
  b.press('C'); b.app.home();
  choose(b.app, 'more', 'FAMILY', 'GOALS', 'BIRTHDAYS');
  expect(b.app.describe()).toContain('MY BIRTHDAY');
  b.press('B');
  expect(b.windows.birthday).toBe(1);
  a.app.update({ birthday: null });
  await a.family.sync();
  await b.family.sync();
  expect(b.family.relatives[0]!.birthday).toBeUndefined();
  // An older game, which says nothing of birthdays, erases nothing.
  a.app.update({ birthday: '05-05' });
  await a.family.sync();
  const { birthday: _, ...old } = { birthday: 0, card: { name: 'LUNA', stage: 'adult', teenForm: null, form: 'good' }, scores: [], visits: [], taken: [] };
  await ask(a, '/sync', old);
  await b.family.sync();
  expect(b.family.relatives[0]!.birthday).toBe('05-05');
  for (const bad of ['05-32', 7, '2000-05-05']) await ask(a, '/sync', { ...old, birthday: bad });
  await b.family.sync();
  expect(b.family.relatives[0]!.birthday).toBe('05-05');
});

it('keeps only what a save may hold', () => {
  const save = { ...newSave(NOON), birthday: '12-24', feasts: { me: 2026 }, contests: { told: 5, seen: 4 } };
  expect(parseSave(JSON.stringify(save))).toMatchObject({ birthday: '12-24', feasts: { me: 2026 }, contests: { told: 5, seen: 4 } });
  const bad = { ...save, birthday: '1990-12-24', feasts: { me: 'x' }, contests: 3, year: { of: 'x' } };
  expect(parseSave(JSON.stringify(bad))).toMatchObject({ birthday: null, feasts: {}, contests: { told: 0, seen: 0 }, year: { of: 0 } });
});

// --- The first tournament ------------------------------------------------------

it('runs the first tournament of 2027 from start to finish', async () => {
  clock = new Date(2026, 11, 28, 12).getTime();
  const fresh = { cups: { told: 0, seen: 0 }, year: { ...newSave(clock).year, told: 2026 } };
  const [a, b, c] = [phone('LUNA', fresh), phone('PULLA', fresh), phone('NALLE', fresh)];
  const all = [a, b, c];
  await phones(...all);
  const daily = async (p: Phone) => {
    p.refresh();
    await p.family.sync();
    const told: string[] = [];
    for (let i = 0; i < 8; i++) { p.wait(1600); if (p.app.scene.constructor.name !== 'HomeScene') told.push(p.app.scene.constructor.name); p.press('C'); }
    return told;
  };
  const first = weekOf(new Date(2027, 0, 4, 12).getTime());
  expect(isCupWeek(first)).toBe(true);
  expect(isCupWeek(first - 1)).toBe(false);
  const games = cupGames(first);
  const log: Record<string, string[]> = {};
  for (let day = 0; day < 16; day++) {
    clock = new Date(2026, 11, 28 + day, 12).getTime();
    const date = new Date(clock).toLocaleDateString('sv');
    for (const [i, p] of all.entries()) for (const name of await daily(p)) if (/Cup|Podium/.test(name)) (log[date] ??= []).push(`${i}:${name}`);
    if (date === '2027-01-03') for (const game of games) a.app.recordScore(game, 500); // too early to count
    if (date === '2027-01-05') { a.app.recordScore(games[0]!, 5); b.app.recordScore(games[0]!, 9); c.app.recordScore(games[1]!, 3); }
    if (date === '2027-01-10') { b.app.recordScore(games[1]!, 8); b.app.recordScore(games[2]!, 4); }
    if (date === '2027-01-11') for (const game of games) c.app.recordScore(game, 900); // too late
    for (const p of all) { await settle(); await p.family.sync(); }
  }
  // Told to everyone on the first day, and the result on the day after.
  expect(log).toEqual({ '2027-01-04': ['0:CupScene', '1:CupScene', '2:CupScene'], '2027-01-11': ['0:PodiumScene', '1:PodiumScene', '2:PodiumScene'] });
  expect(a.family.cup!.winners).toEqual([b.app.save.family!.id]);
  expect(b.app.save.coins - a.app.save.coins).toBeGreaterThan(0);
});
