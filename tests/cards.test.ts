import { afterEach, beforeEach, expect, it } from 'vitest';
import { deliver } from '../server/notify';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { newSave, parseSave } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { catchTime, flightTime } from '../src/family/ball';
import { FamilyClient } from '../src/family/client';
import { GREETINGS, greetingsAt } from '../src/family/greetings';
import { BOARDS, isView, type FamilyView, type JoinReply } from '../src/family/protocol';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { choose, pick } from './menu';

const NOON = new Date(2026, 5, 3, 12).getTime();
const DAY = 86_400_000;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

function phone(name: string, changes: Partial<Pet> = {}) {
  const save = { ...newSave(clock, 'en'), cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 } };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...changes };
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
  return { app, family, net, files, wait, press };
}
type Phone = ReturnType<typeof phone>;
const settle = () => new Promise((done) => setTimeout(done, 60));
async function twoPhones(a = phone('LUNA'), b = phone('PULLA')): Promise<[Phone, Phone]> {
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b];
}

// --- Greetings ---

it('sends a postcard, which is read once and can be answered', async () => {
  const [a, b] = await twoPhones();
  choose(a.app, 'more', 'FAMILY', 'CARDS AND GAMES', 'POSTCARD', 'VILLE', 'GOOD LUCK!');
  expect(a.app.describe()).toBe('TO VILLE: GOOD LUCK!. B SEND  C BACK');
  a.wait(500);
  a.press('B');
  expect(a.app.describe()).toBe('CARD SENT!');
  await settle();
  expect(a.app.save.family!.cards).toEqual([]);
  a.press('A');
  expect(a.app.describe()).toBe('CARDS AND GAMES menu: POSTCARD');
  a.press('B' + 'B');
  expect(a.app.describe()).toBe('AGAIN TOMORROW');

  await b.family.sync();
  b.wait(100);
  expect(b.app.describe()).toBe('ÄITI: GOOD LUCK!. B REPLY  C CLOSE');
  expect(b.app.pet.happy).toBe(60);
  await settle();
  b.wait(700);
  b.press('B');
  pick(b.app, 'THANK YOU!');
  b.press('B');
  await settle();
  b.wait(3000);
  expect(b.app.describe()).toContain('Your adult PULLA');
  expect(b.family.nextCard()).toBeNull();

  // Whoever gets a card may always answer it, even on the same day.
  await a.family.sync();
  a.press('ACCCCC');
  a.wait(1000);
  expect(a.app.describe()).toContain('VILLE: THANK YOU!');
  expect(a.family.canGreet(a.family.relatives[0]!)).toBe(true);
  a.press('C');
  expect(a.app.describe()).toContain('Your adult LUNA');
});

it('keeps a greeting written offline, and leaves one it cannot read for later', async () => {
  const [a, b] = await twoPhones();
  a.net.up = false;
  a.family.greet(a.family.relatives[0]!, 'hug');
  await settle();
  expect(parseSave(a.files.get('save')!)!.family!.cards).toMatchObject([{ text: 'hug' }]);
  a.net.up = true;
  await a.family.sync();
  await b.family.sync();
  expect(b.family.nextCard()).toMatchObject({ text: 'hug' });
  (b.family.view!.cards![0] as { text: string }).text = 'from-the-future';
  expect(b.family.nextCard()).toBeNull();
  expect(b.app.save.family!.taken).toEqual([]);
});

it('has a picture and words for every greeting, in its season', () => {
  const on = (month: number, day: number) => greetingsAt(new Date(2026, month, day, 12).getTime());
  expect(on(5, 3)).toEqual(['morning', 'night', 'miss', 'hug', 'congrats', 'thanks', 'luck', 'visit']);
  expect(on(11, 24)[0]).toBe('christmas');
  expect(on(11, 28).slice(0, 2)).toEqual(['christmas', 'newyear']);
  expect(on(11, 31)[0]).toBe('newyear');
  expect(on(0, 3)[0]).toBe('newyear');
  expect(on(3, 5)[0]).toBe('easter');
  expect(on(4, 1)[0]).toBe('vappu');
  expect(on(5, 19)[0]).toBe('midsummer');
  expect([on(1, 14)[0], on(1, 15)[0], on(4, 10)[0], on(9, 31)[0], on(10, 8)[0]]).toEqual(['valentine', 'shrove', 'mothers', 'halloween', 'fathers']);
  expect(on(11, 6).slice(0, 2)).toEqual(['christmas', 'independence']);
  expect(new Set(GREETINGS).size).toBe(21);
});

it('shows every postcard', async () => {
  const [a] = await twoPhones();
  const seen = new Set<string>();
  for (const [month, day] of [[11, 28], [3, 5], [4, 1], [5, 19], [1, 14], [1, 15], [4, 10], [9, 31], [10, 8], [11, 6]] as const) {
    clock = new Date(2026, month, day, 12).getTime();
    a.app.setPet({ ...a.app.pet, lastTick: clock });
    a.app.home();
    choose(a.app, 'more', 'FAMILY', 'CARDS AND GAMES', 'POSTCARD', 'VILLE');
    for (const text of greetingsAt(clock)) {
      a.press('B');
      a.wait(1500);
      const s = new Screen();
      a.app.draw(s);
      seen.add(s.pixels.join(''));
      expect(a.app.describe()).toContain('TO VILLE');
      a.press('C');
      a.press('A');
      expect(text).toBeTruthy();
    }
  }
  expect(seen.size).toBeGreaterThanOrEqual(19);
});

// --- The ball ---

/** Catches the ball at just the right time. */
function catchBall(p: Phone) {
  const { count } = p.family.ballWith(p.family.relatives[0]!);
  p.press('B');
  for (let t = 0; t < flightTime(count); t += 25) p.app.tick(25);
  p.press('B');
}

it('throws a ball back and forth, one throw at a time', async () => {
  const [a, b] = await twoPhones();
  choose(a.app, 'more', 'FAMILY', 'CARDS AND GAMES', 'BALL', 'VILLE');
  expect(a.app.describe()).toBe('VILLE. A NEW BALL!. B THROW  C BACK');
  a.press('B');
  expect(a.app.scene.busy).toBe(true);
  a.wait(1500);
  expect(a.app.describe()).toContain('THEIR TURN');
  a.press('B'); // nothing to throw
  await settle();
  expect(a.app.save.family!.throws).toEqual([]);

  // It shows up by itself on the other phone.
  await b.family.sync();
  b.wait(100);
  expect(b.app.describe()).toBe('ÄITI. NOW 1  BEST 1. B CATCH  C LATER');
  const { coins } = b.app.save;
  catchBall(b);
  expect(b.app.describe()).toContain('2 IN A ROW!');
  expect(b.app.save.coins).toBe(coins + 1);
  b.wait(1500);
  await settle();

  // A is still watching, and sees it coming.
  a.wait(16_000);
  await settle();
  a.wait(100);
  expect(a.app.describe()).toContain('NOW 2  BEST 2');
  catchBall(a);
  await settle();
  expect(a.family.ballWith(a.family.relatives[0]!)).toMatchObject({ count: 3, best: 3, mine: false, moves: 3 });
});

it('starts over after a miss, but remembers the best', async () => {
  const [a, b] = await twoPhones();
  const [ville, äiti] = [a.family.relatives[0]!, b.family.relatives[0]!];
  for (let i = 0; i < 3; i++) {
    a.family.throwTo(ville, true); await settle(); await b.family.sync();
    b.family.throwTo(äiti, true); await settle(); await a.family.sync();
  }
  expect(a.family.ballWith(ville)).toMatchObject({ count: 6, best: 6, mine: true });
  choose(a.app, 'more', 'FAMILY', 'CARDS AND GAMES', 'BALL');
  expect(a.app.describe()).toBe('THROW TO WHOM? menu: VILLE YOURS!');
  a.press('BB');
  a.press('B'); // far too early
  a.wait(1000);
  expect(a.app.describe()).toContain('MISSED! A NEW BALL!');
  a.wait(3000);
  await settle();
  expect(a.family.ballWith(ville)).toMatchObject({ count: 1, best: 6, mine: false, moves: 7 });
  // Doing nothing is a miss as well.
  await b.family.sync();
  b.wait(100);
  b.press('B');
  b.wait(flightTime(1) + catchTime(1) + 3000);
  await settle();
  expect(b.family.ballWith(äiti)).toMatchObject({ count: 1, best: 6, mine: false, moves: 8 });
});

it('can be left for later, and delivers a throw only once', async () => {
  const [a, b] = await twoPhones();
  a.family.throwTo(a.family.relatives[0]!, true);
  await settle();
  await b.family.sync();
  b.wait(100);
  expect(b.app.describe()).toContain('B CATCH');
  b.press('C');
  b.wait(1000);
  expect(b.app.describe()).toContain('Your adult PULLA');
  expect(b.family.throwers).toHaveLength(1);

  // The answer is lost on the way, so the same throw goes out again.
  const äiti = b.family.relatives[0]!;
  const before = b.app.save.family!;
  b.family.throwTo(äiti, true);
  await settle();
  b.app.update({ family: { ...before, throws: [{ to: äiti.id, moves: 1, hit: true }] } });
  await b.family.sync();
  expect(b.family.ballWith(äiti)).toMatchObject({ count: 2, moves: 2, mine: false });
  // Both throwing the first ball at once leaves one ball, not two.
  env.DB.batch([env.DB.prepare('DELETE FROM balls')]);
  await a.family.sync(); await b.family.sync();
  a.net.up = b.net.up = false;
  a.family.throwTo(a.family.relatives[0]!, true);
  b.family.throwTo(b.family.relatives[0]!, true);
  await settle();
  a.net.up = b.net.up = true;
  await a.family.sync(); await b.family.sync(); await a.family.sync();
  const [mine, theirs] = [a.family.ballWith(a.family.relatives[0]!), b.family.ballWith(b.family.relatives[0]!)];
  expect([mine.mine, theirs.mine].sort()).toEqual([false, true]);
  expect([mine.count, theirs.count]).toEqual([1, 1]);
});

it('leaves out pets that cannot catch, and ends with the family', async () => {
  const [a, b] = await twoPhones(phone('LUNA'), phone('PULLA', { stage: 'egg', ageMinutes: 0 }));
  choose(a.app, 'more', 'FAMILY', 'CARDS AND GAMES', 'BALL', 'VILLE');
  expect(a.app.describe()).toBe('STILL AN EGG');
  a.press('A');
  b.app.setPet({ ...b.app.pet, stage: 'adult', form: 'ok', ageMinutes: 9000, lastTick: clock });
  await b.family.sync();
  await a.family.sync();
  a.press('BB');
  a.press('B');
  await b.family.leave();
  await a.family.sync();
  a.wait(3000);
  a.press('B' + 'CCCCCC');
  a.wait(100);
  expect(a.app.describe()).toContain('Your adult LUNA');
});

it('stays inside the family and within reason on the server', async () => {
  const post = async <T>(path: string, body: object, token = '') =>
    (await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { Authorization: `Bearer ${token}` } }), env, clock)).json() as Promise<T>;
  const card = { name: 'X', stage: 'teen', teenForm: 'wild', form: null, hobby: 'music' };
  const [a, stranger] = [await post<JoinReply>('/create', { nick: 'A', card, scores: [] }), await post<JoinReply>('/create', { nick: 'S', card, scores: [] })];
  const b = await post<JoinReply>('/join', { nick: 'B', card, scores: [], code: a.view.code });
  const sync = async (token: string, more: object) => (await post<{ view: FamilyView }>('/sync', { card, scores: [], visits: [], taken: [], version: 3, ...more }, token)).view;
  const cards = (n: number, to: string) => Array.from({ length: n }, (_, i) => ({ id: `card-${to.slice(0, 8)}-${i}`, to, text: 'hug' }));
  await sync(stranger.token, { cards: cards(1, a.view.me), throws: [{ to: a.view.me, moves: 0, hit: true }] });
  await sync(a.token, { cards: cards(1, a.view.me), throws: [{ to: a.view.me, moves: 0, hit: true }] });
  let view = await sync(a.token, {});
  expect(view.members[0]!.card.hobby).toBe('music');
  expect([view.cards, view.balls]).toEqual([[], []]);
  await sync(b.token, { cards: [...cards(30, a.view.me), { id: 'x', to: a.view.me, text: 'hug' }, { id: 'card-long-text', to: a.view.me, text: 'y'.repeat(200) }] });
  view = await sync(a.token, {});
  expect(view.cards).toHaveLength(10);
  expect(isView(view)).toBe(true);
  expect(isView({ ...view, cards: [{ id: 1 }] })).toBe(false);
  expect(isView({ ...view, balls: [{ with: b.view.me }] })).toBe(false);
  // Out of turn, or after the fact, a throw changes nothing.
  await sync(b.token, { throws: [{ to: a.view.me, moves: 0, hit: true }] });
  await sync(b.token, { throws: [{ to: a.view.me, moves: 1, hit: true }] });
  view = await sync(a.token, { throws: [{ to: b.view.me, moves: 5, hit: true }] });
  expect(view.balls).toEqual([{ with: b.view.me, mine: true, count: 1, best: 1, moves: 1 }]);
  await post('/leave', {}, b.token);
  view = await sync(a.token, {});
  expect([view.cards, view.balls]).toEqual([[], []]);
});

it('tells games from before only of the score lists they know', async () => {
  const post = async (path: string, body: object, token = '') =>
    (await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { Authorization: `Bearer ${token}` } }), env, clock)).json() as Promise<JoinReply>;
  const card = { name: 'X', stage: 'teen', teenForm: 'wild', form: null };
  const a = await post('/create', { nick: 'A', card, scores: BOARDS.map((board) => ({ board, score: 5, at: null })), version: 3 });
  const lists = async (version?: number) => (await post('/sync', { card, scores: [], visits: [], taken: [], version }, a.token)).view.scores.length;
  expect([await lists(), await lists(2), await lists(3), await lists(4)]).toEqual([6, 8, 9, 12]);
});

it('tells about cards and balls on the phone, unless the player is there already', async () => {
  const notes: string[] = [];
  const [a, b] = await twoPhones();
  await env.DB.batch([env.DB.prepare('INSERT INTO phones (id, endpoint, p256dh, auth, language, name, "offset", member, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind('p', 'https://fcm.googleapis.com/x', '', '', 'fi', 'PULLA', 0, b.app.save.family!.id, clock)]);
  const list = async () => (await env.DB.prepare('SELECT kind, who FROM notes ORDER BY kind').all<{ kind: string; who: string }>()).results.map(({ kind, who }) => `${kind} ${who}`);
  a.family.greet(a.family.relatives[0]!, 'hug');
  a.family.throwTo(a.family.relatives[0]!, true);
  await settle();
  notes.push(...await list());
  expect(notes).toEqual(['card ÄITI', 'throw ÄITI']);
  await b.family.sync();
  expect(await list()).toEqual([]);
  // A quiet minute once an hour cleans up.
  await deliver(env, Math.ceil(clock / DAY) * DAY);
});
