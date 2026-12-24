import { afterEach, beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { newSave, parseSave } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import { isView, type FamilyView, type JoinReply } from '../src/family/protocol';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { choose } from './menu';

const NOON = new Date(2026, 5, 3, 12).getTime();
const DAY = 86_400_000;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

function phone(name: string, changes: Partial<Pet> = {}) {
  const save = { ...newSave(NOON, 'en'), cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 } };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...changes };
  const files = new Map<string, string>();
  const app = new App({ save, now: () => clock, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const net = { up: true };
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
async function twoPhones(a = phone('LUNA'), b = phone('PULLA')): Promise<[Phone, Phone]> {
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b];
}
const openDuels = (p: Phone) => choose(p.app, 'more', 'FAMILY', 'CARDS AND GAMES', 'CONTESTS');

/** Lets the pet run into cactuses after some jumps, and leaves the result. */
function playJump(p: Phone): number {
  p.wait(60_000);
  const score = Number(/Score (\d+)/.exec(p.app.describe())?.[1]);
  p.press('A');
  return score;
}

it('starts a contest from the menu', async () => {
  const [a, b] = await twoPhones();
  openDuels(a);
  expect(a.app.describe()).toBe('CONTESTS menu: START A NEW ONE');
  a.press('B');
  expect(a.app.describe()).toBe('AGAINST WHOM? menu: VILLE');
  a.press('B');
  expect(a.app.describe()).toBe('VILLE menu: STOP IT');
  a.press('AAAAA');
  expect(a.app.describe()).toBe('VILLE menu: TOWER');
  a.press('BB');
  a.wait(750); // the first block is above the ground floor
  a.press('A');
  a.wait(60_000); // the rest come down by themselves, until one misses
  expect(a.app.describe()).toContain('Score');
  a.press('A');
  expect(a.app.describe()).toBe('CONTEST SENT!');
  await settle();
  await b.family.sync();
  expect(b.family.duels).toMatchObject([{ from: { nick: 'ÄITI' }, duel: { game: 'tower', score: a.app.save.highScores.tower } }]);
});

it('carries a contest from one phone to the other and back', async () => {
  const [a, b] = await twoPhones();
  const [ville] = a.family.relatives;
  a.family.challengeTo(ville!, 'jump', 12);
  expect(a.family.isDuelling(ville!)).toBe(true); // before the server knows
  await settle();
  expect(a.family.isDuelling(ville!)).toBe(true);
  expect(a.app.save.family!.duels).toEqual([]);
  await b.family.sync();
  b.wait(700);
  expect(b.app.describe()).toBe('ÄITI dares you to beat 12 in JUMP. B: play. C: later.');
  b.press('C');
  b.wait(500);
  expect(b.app.describe()).toContain('Your adult PULLA'); // not again right away
  openDuels(b);
  expect(b.app.describe()).toBe('CONTESTS menu: ÄITI JUMP');
  b.press('B');
  b.wait(700);
  b.press('B');
  expect(b.app.describe()).not.toContain('streak');
  b.press('B');
  const score = playJump(b);
  expect(score).toBeLessThan(12);
  b.wait(100);
  expect(b.app.describe()).toBe(`ÄITI WON ${score}-12`);
  await settle();
  expect(b.family.duels).toEqual([]);

  await a.family.sync();
  a.wait(100);
  expect(a.app.describe()).toBe(`YOU WON! 12-${score}`);
  expect(a.app.save.coins).toBe(25);
  a.wait(1000);
  a.press('A');
  await settle();
  a.wait(500);
  expect(a.app.describe()).toContain('Your adult LUNA'); // told once
  expect(a.family.isDuelling(ville!)).toBe(false);
  expect(a.family.view!.duels).toEqual([]);
});

it('keeps an answer given offline until it can be delivered', async () => {
  const [a, b] = await twoPhones();
  a.family.challengeTo(a.family.relatives[0]!, 'jump', 5);
  await settle();
  await b.family.sync();
  b.net.up = false;
  b.family.answerDuel(b.family.duels[0]!.duel, 9);
  await settle();
  expect(b.family.duels).toEqual([]); // done here, though the server doesn't know
  expect(parseSave(JSON.stringify(b.app.save))!.family!.duels).toHaveLength(1);
  b.net.up = true;
  await b.family.sync();
  expect(b.app.save.family!.duels).toEqual([]);
  await a.family.sync();
  expect(a.family.nextVerdict()!.duel).toMatchObject({ score: 5, answer: 9 });
});

it('waits for the pet to be old enough, and a week at most', async () => {
  const [a, b] = await twoPhones(undefined, phone('PULLA', { stage: 'baby', form: null, ageMinutes: 60 }));
  a.family.challengeTo(a.family.relatives[0]!, 'tower', 5);
  await settle();
  await b.family.sync();
  b.wait(300);
  expect(b.app.describe()).toContain('Your baby PULLA');
  openDuels(b);
  b.press('B');
  expect(b.app.describe()).toBe('WHEN OLDER');
  clock += 8 * DAY;
  await a.family.sync();
  expect(a.family.view!.duels).toEqual([]);
  expect(a.family.isDuelling(a.family.relatives[0]!)).toBe(false);
});

it('offers only games both can play, and none against eggs or those away', async () => {
  const [a] = await twoPhones(undefined, phone('PULLA', { stage: 'baby', form: null, ageMinutes: 60 }));
  openDuels(a);
  a.press('BB');
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) { seen.add(a.app.describe()); a.press('A'); }
  expect([...seen]).toEqual(['VILLE menu: STOP IT', 'VILLE menu: BUBBLES']);
  a.press('C');
  a.family.view!.members.find((m) => m.nick === 'VILLE')!.card.stage = 'egg';
  a.press('B');
  expect(a.app.describe()).toBe('STILL AN EGG');
});

// --- The server ----------------------------------------------------------

const card = { name: 'A', stage: 'adult', teenForm: null, form: 'ok' };
async function post<T>(path: string, body: unknown, token = '', now = NOON) {
  const reply = await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { Authorization: `Bearer ${token}` } }), env, now);
  return await reply.json() as T;
}
const sync = async (token: string, changes: object = {}, now = NOON) =>
  (await post<{ view: FamilyView }>('/sync', { card, scores: [], visits: [], taken: [], ...changes }, token, now)).view;
async function family() {
  const a = await post<JoinReply>('/create', { nick: 'A', card, scores: [] });
  const b = await post<JoinReply>('/join', { nick: 'B', card, scores: [], code: a.view.code });
  const c = await post<JoinReply>('/join', { nick: 'C', card, scores: [], code: a.view.code });
  return { a: { ...a, id: a.view.me }, b: { ...b, id: b.view.me }, c: { ...c, id: c.view.me } };
}

it('server: one contest at a time per pair, within the family, answered once by the right person', async () => {
  const { a, b, c } = await family();
  const other = await post<JoinReply>('/create', { nick: 'X', card, scores: [] });
  const ask = (id: string, to: string) => ({ id, kind: 'ask', to, game: 'jump', score: 7 });
  await sync(a.token, { duels: [ask('duel-0001', b.id), ask('duel-0002', b.id), ask('duel-0003', a.id), ask('duel-0004', other.view.me), ask('duel-0005', c.id)] });
  expect((await sync(b.token)).duels).toEqual([{ id: 'duel-0001', from: a.id, to: b.id, game: 'jump', score: 7, answer: null }]);
  await sync(c.token, { duels: [{ id: 'duel-0001', kind: 'answer', score: 99 }] });
  await sync(b.token, { duels: [{ id: 'duel-0001', kind: 'answer', score: 3 }] });
  await sync(b.token, { duels: [{ id: 'duel-0001', kind: 'answer', score: 50 }] });
  const mine = async () => (await sync(a.token)).duels!.map((d) => [d.id, d.answer]);
  expect(await mine()).toEqual([['duel-0001', 3], ['duel-0005', null]]);
  await sync(b.token, { duels: [{ id: 'duel-0001', kind: 'seen' }] }); // not B's to say
  expect(await mine()).toHaveLength(2);
  await sync(a.token, { duels: [{ id: 'duel-0001', kind: 'seen' }] });
  expect(await mine()).toEqual([['duel-0005', null]]);
  await post('/leave', {}, c.token);
  expect(await mine()).toEqual([]);
  for (const bad of [{ ...ask('duel-0009', b.id), score: 0 }, { ...ask('duel-0009', b.id), game: 'chess' }, { id: 'duel-0009', kind: 'answer', score: -1 }, null]) await sync(a.token, { duels: [bad] });
  expect(await mine()).toEqual([]);
});

it('server: tells games from before versions only what they understand', async () => {
  const { a, b } = await family();
  const scores = [{ board: 'jump', score: 9, at: NOON }, { board: 'tower', score: 11, at: NOON }];
  const fancy = { ...card, home: ['sofa', 'jacuzzi'], traits: ['kind'] };
  await sync(a.token, { scores, card: fancy });
  const old = await sync(b.token, { parties: true });
  expect(old.scores.map((s) => s.board)).toEqual(['jump']);
  const fresh = await sync(b.token, { parties: true, version: 2 });
  expect(fresh.scores.map((s) => s.board).sort()).toEqual(['jump', 'tower']);
  expect(fresh.members[0]!.card).toEqual(fancy);
  expect(isView(fresh)).toBe(true);
  expect(isView({ ...fresh, duels: [{ id: 'duel-0001', from: a.id, to: b.id, game: 'chess', score: 1, answer: null }] })).toBe(true);
  expect(isView({ ...fresh, duels: [7] })).toBe(false);
  const late = await post<JoinReply>('/join', { nick: 'D', card, scores: [], code: a.view.code });
  expect(late.view.scores.map((s) => s.board)).toEqual(['jump']);
});

it('finds its way home when the last relative leaves during a contest', async () => {
  const [a, b] = await twoPhones();
  openDuels(a);
  a.press('BBAAAB' + 'B'); // against Ville, the fourth game: jump
  await b.family.leave();
  await a.family.sync();
  playJump(a);
  await settle();
  a.press('BBCCCCCC'); // past any messages and out of the menus
  a.app.draw(new Screen());
  expect(a.app.describe()).toContain('Your adult LUNA');
});

it('goes home from the pages of a family that is no more', async () => {
  const [a, b] = await twoPhones();
  choose(a.app, 'more', 'FAMILY', 'VISIT', 'VILLE'); // visiting Ville
  expect(a.app.describe()).toContain('PULLA');
  env.DB = memoryDatabase(); // the server has forgotten everyone
  await a.family.sync();
  expect(a.app.save.family).toBeNull();
  expect(a.app.describe()).toContain('Your adult LUNA');

  // A contest is played to its end, and then nobody is told.
  openDuels(b);
  b.press('BBAAAB' + 'B');
  await b.family.sync();
  expect(b.app.save.family).toBeNull();
  playJump(b);
  b.press('BBCCCCCC');
  expect(b.app.describe()).toContain('Your adult PULLA');
});
