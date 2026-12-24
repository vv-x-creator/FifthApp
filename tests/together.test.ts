import { afterEach, beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { newSave, parseSave } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { drawBuild } from '../src/display/builds';
import { FamilyClient } from '../src/family/client';
import { easter, isView, isWeekend, WEEKENDS, weekendOf, weekOf } from '../src/family/protocol';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import { choose } from './menu';

const DAY = 86_400_000;
const FRIDAY = new Date(2026, 11, 25, 12).getTime();
const SATURDAY = FRIDAY + DAY;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = SATURDAY; });
afterEach(() => setLanguage('fi'));
const dayOf = (now: number) => { const d = new Date(now); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY; };

function phone(name: string) {
  const save = { ...newSave(clock, 'en'), contests: { told: 1e6, seen: 1e6 } };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90 };
  Object.assign(save, { outfits: ['santa', 'party', 'scarf'], surprise: { day: dayOf(clock), feted: 1 } });
  const net = { up: true };
  const files = new Map<string, string>();
  const app = new App({ save, now: () => clock, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, net, wait, press };
}
type Phone = ReturnType<typeof phone>;
const settle = () => new Promise((done) => setTimeout(done, 60));
async function twoPhones(): Promise<[Phone, Phone]> {
  const [a, b] = [phone('LUNA'), phone('PULLA')];
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b];
}
const quiet = (p: Phone) => p.app.update({ weekends: { ...p.app.save.weekends, told: weekOf(clock) } });

// --- Weekends ---

it('builds something every other weekend, fit for the season', () => {
  const at = (year: number, month: number, day: number) => weekendOf(weekOf(Date.UTC(year, month, day, 12)));
  expect(at(2026, 11, 26)).toBe('snowman');
  expect([at(2027, 0, 2), at(2027, 0, 9)]).toEqual([null, 'snowman']);
  for (let year = 2026; year < 2040; year++) {
    const sunday = new Date(easter(year) * DAY);
    expect(at(year, sunday.getUTCMonth(), sunday.getUTCDate())).toBe('eggs');
  }
  const seen = new Set(Array.from({ length: 60 }, (_, i) => weekendOf(2973 + i)));
  expect(seen).toEqual(new Set([null, ...WEEKENDS]));
  expect([FRIDAY, SATURDAY, SATURDAY + DAY, SATURDAY + 2 * DAY].map(isWeekend)).toEqual([false, true, true, false]);
});

it('counts every game played over the weekend, and rewards everyone alike', async () => {
  const [a, b] = await twoPhones();
  expect(a.family.weekend).toMatchObject({ kind: 'snowman', goal: 12, total: 0, done: false });
  a.wait(100);
  expect(a.app.describe()).toBe('THE FAMILY BUILDS: A SNOWMAN. 0/12 GAMES PLAYED. EVERY GAME HELPS');
  a.wait(600);
  a.press('C');
  a.wait(500);
  expect(a.app.describe()).toContain('Your adult LUNA'); // announced only once
  for (let i = 0; i < 11; i++) a.app.recordScore('jump', 0, false); // losing helps, too
  await settle();
  await b.family.sync();
  expect(b.family.weekend).toMatchObject({ total: 11, rows: [{ nick: 'ÄITI', count: 11 }, { nick: 'VILLE', count: 0, mine: true }] });
  quiet(b);
  const before = [a.app.save.coins, b.app.save.coins];
  b.app.recordScore('jump', 1, false);
  await settle();
  b.wait(100);
  expect(b.app.describe()).toBe('THE SNOWMAN IS READY! +15 COINS');
  await a.family.sync();
  a.wait(100);
  expect(a.app.describe()).toBe('THE SNOWMAN IS READY! +15 COINS');
  expect([a.app.save.coins - before[0]!, b.app.save.coins - before[1]!]).toEqual([15, 15]);
  expect(a.app.save.photos).toMatchObject([{ kind: 'weekend', thing: 'snowman', guests: [{ name: 'PULLA' }] }]);
  a.wait(2000);
  a.press('B');
  await a.family.sync();
  a.wait(1500);
  expect(a.app.describe()).toBe('A NEW HOBBY! FOOTBALL: BEGINNER');
  a.press('A');
  a.wait(500);
  expect(a.app.describe()).toContain('Your adult LUNA');
});

it('takes in games played offline a day too late, and leaves weekdays alone', async () => {
  const [a, b] = await twoPhones();
  quiet(a); quiet(b);
  a.net.up = false;
  for (let i = 0; i < 12; i++) a.app.recordScore('jump', 1, false);
  await settle();
  clock += 2 * DAY; // Monday
  a.net.up = true;
  await a.family.sync();
  expect(a.app.save.family!.parts).toEqual([]);
  expect(a.family.weekend).toBeNull();
  a.app.setPet({ ...a.app.pet, lastTick: clock }); // well looked after meanwhile
  a.wait(100);
  expect(a.app.describe()).toContain('THE SNOWMAN IS READY!');
  await b.family.sync();
  expect(b.family.nextBuilt()).toBe(weekOf(SATURDAY));
  b.app.recordScore('jump', 1, false);
  await settle();
  expect(b.app.save.family!.parts).toEqual([]);
});

it('shows what comes next between weekends, and forgets who has left', async () => {
  clock = FRIDAY;
  const [a, b] = await twoPhones();
  expect(a.family.weekend).toBeNull();
  choose(a.app, 'more', 'FAMILY', 'GOALS', 'WEEKEND WORK');
  a.wait(600);
  expect(a.app.describe()).toBe('THE FAMILY BUILDS: A SNOWMAN. BEGINS ON SAT 26.12.');
  a.press('A');
  expect(a.app.describe()).toBe('GOALS menu: WEEKEND WORK');
  clock = SATURDAY;
  quiet(b);
  b.app.recordScore('jump', 1, false);
  await settle();
  expect(await b.family.leave()).toBeNull();
  await a.family.sync();
  expect(a.family.weekend).toMatchObject({ total: 0 });
  const rows = await env.DB.prepare('SELECT * FROM parts').all();
  expect(rows.results).toEqual([]);
});

it('refuses weekend news that makes no sense', async () => {
  const [a] = await twoPhones();
  const { view } = a.family;
  expect(isView(view)).toBe(true);
  const { weekend: _, ...old } = view!;
  expect(isView(old)).toBe(true); // from a server that doesn't know it
  for (const weekend of [null, 4, { goal: 0, parts: [], won: [] }, { goal: 5, parts: [{ member: 'x' }], won: [] }, { goal: 5, parts: [], won: ['x'] }]) expect(isView({ ...view, weekend })).toBe(false);
});

it('draws everything there is to build, from nothing to finished', () => {
  for (const kind of WEEKENDS) {
    const ink = [0.02, 0.5, 1].map((part) => { const s = new Screen(); drawBuild(s, kind, part, 700, 48, 80); return s.pixels.reduce((sum, p) => sum + p, 0); });
    expect(ink[1]).toBeGreaterThan(ink[0]!);
    expect(ink[2]).toBeGreaterThan(ink[1]!);
  }
});

// --- Friends ---

it('makes friends of pets that visit each other, on both phones', async () => {
  const [a, b] = await twoPhones();
  quiet(a); quiet(b);
  const ville = () => a.family.relatives[0]!;
  const visit = async () => {
    a.family.visit(ville(), 'play');
    a.family.visit(ville(), 'cake');
    await settle();
    await b.family.sync();
    for (let i = 0; i < 20 && b.family.nextMail(); i++) { b.wait(3500); b.press('B'); }
    clock += DAY / 12;
  };
  await visit();
  expect(a.family.bondWith(ville())).toBe(0);
  await visit();
  expect(a.family.bondWith(ville())).toBe(1);
  expect(b.family.bondWith(b.family.relatives[0]!)).toBe(1);
  for (const p of [a, b]) {
    for (let i = 0; i < 6 && !p.app.describe().includes('FRIENDS'); i++) { p.press('B'); p.wait(1600); }
    expect(p.app.describe()).toMatch(/^NOW THEY ARE FRIENDS! (LUNA|PULLA)$/);
    p.wait(1600);
    p.press('B');
    p.wait(200);
    expect(p.app.describe()).not.toContain('FRIENDS');
    expect(p.app.save.photos).toMatchObject([{ kind: 'friend' }]);
  }
  choose(a.app, 'more', 'FAMILY', 'VISIT');
  expect(a.app.describe()).toBe('VISIT menu: VILLE FRIEND');
  a.press('B');
  a.wait(1500);
  for (let i = 0; i < 4; i++) await visit();
  expect(a.family.bondWith(ville())).toBe(2);
  expect(parseSave(JSON.stringify(a.app.save))!.family).toEqual(a.app.save.family);
});

it('keeps a friendship through generations', async () => {
  const [a] = await twoPhones();
  for (let i = 0; i < 4; i++) a.family.visit(a.family.relatives[0]!, 'play');
  a.app.newEgg();
  expect(a.family.bondWith(a.family.relatives[0]!)).toBe(1);
});
