import { afterEach, beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { fromCode, newSave, parseSave, toCode, type Save } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import { GAMES } from '../src/games';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { choose, pick } from './menu';

const NOON = new Date(2026, 5, 3, 12).getTime(); // a Wednesday
const DAY = 86_400_000;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

/** One player's phone, talking to the real server code. */
function phone(name: string, changes: Partial<Pet> = {}, given?: Save) {
  const save = { ...given ?? newSave(NOON, 'en'), cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 } };
  if (!given) save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...changes };
  const net = { up: true, requests: 0 };
  const files = new Map<string, string>();
  const app = new App({ save, now: () => clock, persist: (s) => { files.set('save', JSON.stringify(s)); }, beep: () => {}, hourOf: () => 12 });
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const send = (async (url: string, options: RequestInit) => {
    net.requests++;
    if (!net.up) throw new TypeError('offline');
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 16) { app.tick(16); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, net, wait, press, store };
}
type Phone = ReturnType<typeof phone>;
const settle = () => new Promise((done) => setTimeout(done, 60));

async function twoPhones(a = phone('LUNA'), b = phone('PULLA')): Promise<[Phone, Phone]> {
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code.toLowerCase())).toBeNull();
  await a.family.sync();
  return [a, b];
}
const openVisit = (p: Phone) => { choose(p.app, 'more', 'FAMILY', 'VISIT'); p.press('B'); };

it('joins two phones, and brings along best scores from before', async () => {
  const a = phone('LUNA');
  a.app.update({ highScores: { jump: 20, 'left-right': 5 } });
  const [, b] = await twoPhones(a);
  expect(b.family.relatives).toMatchObject([{ nick: 'ÄITI', card: { name: 'LUNA', form: 'good' } }]);
  expect(b.family.ranking('jump', false)).toEqual([{ nick: 'ÄITI', score: 20, mine: false }]);
  expect(b.family.ranking('jump', true)).toEqual([]); // not from this week
});

it('says what went wrong when joining fails', async () => {
  const [a] = await twoPhones();
  const c = phone('X');
  expect(await c.family.join('🐣', a.family.code)).toBe('bad-nick');
  expect(await c.family.join('Ville', a.family.code)).toBe('nick-taken');
  expect(await c.family.join('Mummo', 'ABCD-EFGH')).toBe('bad-code');
  c.net.up = false;
  expect(await c.family.join('Mummo', a.family.code)).toBe('offline');
  expect(c.app.save.family).toBeNull();
});

it('delivers scores played offline to the week they were played in', async () => {
  const [a, b] = await twoPhones();
  a.net.up = false;
  a.app.recordScore('jump', 12);
  a.app.recordScore('jump', 7);
  a.app.recordScore('left-right', 5); // has no list
  await settle();
  expect(a.app.save.family!.scores).toMatchObject([{ board: 'jump', score: 12 }]);
  expect(a.family.ranking('jump', true)).toMatchObject([{ score: 12, mine: true }]); // visible at once
  clock += 7 * DAY;
  a.net.up = true;
  await a.family.sync();
  expect(a.app.save.family!.scores).toEqual([]);
  await b.family.sync();
  expect(b.family.ranking('jump', false)).toMatchObject([{ nick: 'ÄITI', score: 12 }]);
  expect(b.family.ranking('jump', true)).toEqual([]);
});

it('keeps a score added while another request is on its way', async () => {
  const [a] = await twoPhones();
  a.app.recordScore('jump', 5);
  a.app.recordScore('catch', 9);
  await settle();
  expect(a.app.save.family!.scores).toEqual([]);
  expect(a.family.view!.scores).toHaveLength(2);
});

it('knows when a score tops the family', async () => {
  const [a, b] = await twoPhones();
  expect(a.family.isFirst('jump', 50)).toBe(false); // nobody to beat
  b.app.recordScore('jump', 10);
  await settle();
  await a.family.sync();
  expect([9, 10, 11].map((score) => a.family.isFirst('jump', score))).toEqual([false, false, true]);
});

it('visits a relative, plays and leaves a gift, once a day', async () => {
  const [a, b] = await twoPhones();
  openVisit(a);
  expect(a.app.describe()).toContain('PULLA is visiting, from VILLE');
  a.wait(1500);
  a.press('A');
  expect(a.app.pet.happy).toBe(60);
  a.wait(3000);
  a.press('A'); // just for fun from now on
  expect(a.app.describe()).toBe("LET'S PLAY!");
  a.wait(4000);
  a.app.press('B');
  pick(a.app, 'BRING WHAT?', 'CAKE');
  expect(a.app.describe()).toBe('GIFT SENT!');
  await settle();

  await b.family.sync();
  b.wait(32);
  expect(b.app.describe()).toBe('ÄITI: CAME TO PLAY');
  expect(b.app.pet.happy).toBe(60);
  b.wait(1500);
  b.press('A');
  b.wait(32);
  expect(b.app.describe()).toBe('ÄITI: BROUGHT A CAKE');
  expect(b.app.pet).toMatchObject({ happy: 70, snacks: 0, health: 100 }); // never harmful
  b.wait(1500);
  b.press('A');
  await settle();
  b.wait(1000);
  expect(b.app.describe()).toContain('Something new to wear: SCARF'); // for the first gift
  b.press('C');
  expect(b.app.describe()).toContain('Your adult');

  clock += DAY;
  expect(a.family.canVisit(a.family.relatives[0]!, 'play')).toBe(true);
});

it('parties with a relative, each phone pouring for its own pet', async () => {
  const [a, b] = await twoPhones();
  a.app.update({ adult: true });
  b.app.update({ adult: false });
  openVisit(a);
  a.wait(1500);
  a.press('B');
  pick(a.app, 'PARTY');
  expect(a.app.describe()).toBe('WHAT TO DRINK? menu: WINE');
  a.press('C');
  expect(a.family.canVisit(a.family.relatives[0]!, 'party')).toBe(true); // changed one's mind
  a.press('B');
  pick(a.app, 'PARTY');
  a.press('B');
  expect(a.app.describe()).toContain('CHEERS!');
  a.wait(5000);
  expect(a.app.describe()).toBe('WHAT A PARTY!');
  expect(a.app.pet).toMatchObject({ drunk: 60, happy: 90 });
  a.wait(4000);
  a.press('A');
  a.press('B');
  pick(a.app, 'PARTY');
  expect(a.app.describe()).toBe('AGAIN TOMORROW');
  a.press('A');
  pick(a.app, 'BRING WHAT?', 'FLOWER');
  expect(a.app.describe()).toBe('GIFT SENT!'); // a gift is still possible
  await settle();

  // A child's pet has juice, and nothing asks or tells.
  await b.family.sync();
  b.wait(32);
  expect(b.app.describe()).toBe("ÄITI: LET'S PARTY!");
  b.wait(1500);
  b.press('A');
  expect(b.app.describe()).toBe('CHEERS!');
  b.wait(1000);
  b.press('A'); // even if it's cut short
  expect(b.app.pet).toMatchObject({ drunk: 0, happy: 70 });
  expect(b.app.save.gotGift).toBe(false);
  expect(JSON.stringify([a.family.view, b.family.view])).not.toMatch(/adult":|drunk|wine/);
});

it('gives an adult the choice when the party comes to them, and never pours for the young, sick or sleeping', async () => {
  const cases = [[{}, true], [{ stage: 'teen', form: null, teenForm: 'wild', ageMinutes: 4320 }, false], [{ sick: true }, false]] as [Partial<Pet>, boolean][];
  for (const [pet, asked] of cases) {
    env = { DB: memoryDatabase() };
    const [a, b] = await twoPhones(phone('LUNA'), phone('PULLA', pet));
    b.app.update({ adult: true });
    a.family.visit(a.family.relatives[0]!, 'party');
    await settle();
    await b.family.sync();
    b.wait(1500);
    b.press('A');
    expect(b.app.describe()).toBe(asked ? 'WHAT TO DRINK? menu: WINE' : 'CHEERS!');
    b.press('AB');
    b.wait(9000);
    expect(b.app.pet.drunk).toBe(0); // chose juice
  }
});

it('counts down at New Year, and lights up the page', async () => {
  clock = new Date(2026, 11, 31, 20).getTime();
  const [a] = await twoPhones(phone('LUNA', { lastTick: clock }), phone('PULLA', { lastTick: clock }));
  a.app.update({ outfits: ['santa'] });
  openVisit(a);
  a.press('B');
  pick(a.app, 'PARTY');
  a.wait(8000);
  expect(a.app.describe()).toBe('HAPPY NEW YEAR!');
  a.wait(6000);
  expect(a.app.describe()).toContain('PULLA is visiting');
});

it('never delivers a gift twice, even if the app closes before telling the server', async () => {
  const [a, b] = await twoPhones();
  a.family.visit(a.family.relatives[0]!, 'flower');
  await settle();
  await b.family.sync();
  b.net.up = false;
  b.wait(32);
  expect(b.app.describe()).toContain('BROUGHT A FLOWER');
  const again = phone('', {}, parseSave(b.store.getItem('save'))!);
  await again.family.sync();
  again.wait(100);
  expect(again.app.describe()).not.toContain('FLOWER');
  expect(again.app.save.family!.taken).toEqual([]);
});

it('holds visitors until an egg has hatched and games are over', async () => {
  const [a, b] = await twoPhones(phone('LUNA'), phone('', { stage: 'egg', form: null, ageMinutes: 0 }));
  a.family.visit(a.family.relatives[0]!, 'ball');
  await settle();
  await b.family.sync();
  b.wait(200);
  expect(b.app.describe()).toContain('egg');
  expect(b.app.save.family!.taken).toEqual([]);
  // An egg can't be visited either.
  openVisit(a);
  expect(a.app.describe()).toBe('STILL AN EGG');
});

it('leaves the family, but keeps the pet and records', async () => {
  const [a, b] = await twoPhones();
  a.app.recordScore('jump', 5);
  await settle();
  expect(await a.family.leave()).toBeNull();
  expect(a.app.save).toMatchObject({ family: null, highScores: { jump: 5 }, pet: { name: 'LUNA' } });
  await b.family.sync();
  expect(b.family.members.map((m) => m.nick)).toEqual(['VILLE']);
});

it('carries the membership in a backup code, and survives a damaged one', async () => {
  const [a] = await twoPhones();
  expect(fromCode(toCode(a.app.save))!.family).toEqual(a.app.save.family);
  for (const family of [7, 'x', {}, { id: 'a', token: 5 }, []]) {
    expect(parseSave(JSON.stringify({ ...a.app.save, family }))).toMatchObject({ family: null, pet: { name: 'LUNA' } });
  }
  const odd = { ...a.app.save.family, scores: [{ board: 'chess' }], visits: 'no', taken: [3], visited: null };
  expect(parseSave(JSON.stringify({ ...a.app.save, family: odd }))!.family).toMatchObject({ nick: 'ÄITI', scores: [], visits: [], taken: [], visited: {} });
});

it('shows the ranking, with ties sharing a place', async () => {
  const [a, b] = await twoPhones();
  b.app.recordScore('left-right-streak', 4);
  await settle();
  a.app.recordScore('left-right-streak', 4);
  await settle();
  choose(a.app, 'more', 'FAMILY', 'GOALS', 'SCORES');
  expect(a.app.describe()).toMatch(/^LEFT\/RIGHT STREAK, THIS WEEK: 1\. \S+ 4, 1\. \S+ 4$/);
  a.press('B');
  expect(a.app.describe()).toContain('ALL TIME');
  a.press('AA');
  expect(a.app.describe()).toContain('STOP IT, ALL TIME: NO SCORES YET');
  a.wait(16);
});

it.each(['left-right', 'rps'] as const)('plays %s until the first loss from the help page', (id) => {
  const a = phone('LUNA');
  const at = GAMES.findIndex((g) => g.id === id);
  a.press('AAB' + 'A'.repeat(at) + 'B' + 'A');
  expect(a.app.describe()).toContain('STREAK');
  for (let i = 0; i < 400 && a.app.scene.busy; i++) { a.press('A'); a.wait(500); }
  expect(a.app.describe()).toMatch(/You (win|lose)/);
  expect(a.app.save.highScores[id]).toBeUndefined();
});

/** A week goes by, in which the pet has been well looked after. */
function nextWeek(...phones: Phone[]) {
  clock += 7 * DAY;
  for (const { app } of phones) app.setPet({ ...app.pet, lastTick: clock });
}
const wins = (p: Phone, n: number) => { for (let i = 0; i < n; i++) p.app.recordScore('left-right', 3, true); };

it('gathers wins from every phone towards the goal of the week', async () => {
  const [a, b] = await twoPhones();
  a.net.up = false;
  wins(a, 5);
  a.app.recordScore('jump', 4); // lost
  await settle();
  expect(a.family.challenge).toMatchObject({ goal: 20, total: 5, done: false }); // visible at once
  a.net.up = true;
  await a.family.sync();
  await a.family.sync();
  wins(b, 2);
  await settle();
  expect(b.family.challenge).toMatchObject({ total: 7, rows: [{ nick: 'ÄITI', count: 5, mine: false }, { nick: 'VILLE', count: 2, mine: true }] });
  choose(b.app, 'more', 'FAMILY', 'GOALS', 'CHALLENGE');
  b.wait(1500);
  expect(b.app.describe()).toBe('CHALLENGE OF THE WEEK: 20 WINS TOGETHER, 7/20. 5 DAYS LEFT');
  b.press('A');
  b.wait(32);
  expect(b.app.describe()).toBe('CHALLENGE OF THE WEEK: ÄITI 5, VILLE 2');
});

it('celebrates once on every phone, and gives everyone a balloon', async () => {
  const [a, b] = await twoPhones();
  wins(a, 20);
  await settle();
  a.wait(32);
  expect(a.app.describe()).toBe('CHALLENGE WON! WELL DONE, FAMILY!');
  a.wait(7500);
  expect(a.app.describe()).toContain('Something new to wear: BALLOON');
  a.press('B');
  expect(a.app.pet.worn).toEqual(['balloon']);
  await a.family.sync();
  a.wait(1500);
  expect(a.app.describe()).toBe('A NEW HOBBY! MUSIC: BEGINNER'); // after so many rounds
  a.press('A');
  a.wait(1500);
  expect(a.app.describe()).toBe('GETTING BETTER! MUSIC: SKILLED');
  a.press('A');
  a.wait(1000);
  expect(a.app.describe()).toContain('Your adult LUNA');

  await b.family.sync(); // didn't win a single game, but belongs to the family
  b.wait(32);
  expect(b.app.describe()).toContain('CHALLENGE WON!');
  expect(parseSave(JSON.stringify(b.app.save))!.wonWeeks).toHaveLength(1);
});

it('starts a newcomer from the next week if this one is already won', async () => {
  const [a] = await twoPhones();
  wins(a, 20);
  await settle();
  const c = phone('X');
  await c.family.join('Mummo', a.family.code);
  c.wait(100);
  expect(c.app.describe()).toContain('Your adult');
  nextWeek(c);
  await c.family.sync();
  expect(c.family.challenge).toMatchObject({ goal: 36, total: 0, done: false });
  wins(c, 36);
  await settle();
  c.wait(32);
  expect(c.app.describe()).toContain('CHALLENGE WON!');
});

it('delivers last week\'s wins late, and only then lets go of them', async () => {
  const [a] = await twoPhones();
  a.net.up = false;
  wins(a, 20);
  await settle();
  nextWeek(a);
  expect(a.family.challenge).toBeNull(); // nothing known about the new week yet
  expect(a.app.save.family!.wins).toHaveLength(1);
  a.net.up = true;
  await a.family.sync();
  expect(a.app.save.family!.wins).toEqual([]);
  a.wait(32);
  expect(a.app.describe()).toContain('CHALLENGE WON!');
});

it('gets along with a server and a save from before the challenge', async () => {
  const [a] = await twoPhones();
  const { challenge: _c, ...old } = a.family.view!;
  a.family.view = old;
  expect(a.family.challenge).toBeNull();
  expect(a.family.nextTriumph()).toBeNull();
  const save = JSON.parse(JSON.stringify(a.app.save));
  delete save.wonWeeks; delete save.family.wins; delete save.family.since;
  expect(parseSave(JSON.stringify(save))).toMatchObject({ wonWeeks: [], family: { nick: 'ÄITI', wins: [], since: 0 } });
});
