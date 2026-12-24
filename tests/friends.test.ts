import { beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { cupGames, cupPoints, cupStart, cupWinners, FRIEND_CODE_DAYS, isCard, isCupWeek, isView, latestCup, weekOf, type Cup, type FamilyView, type FriendCode, type JoinReply, type PetCard } from '../src/family/protocol';
import { favourIn, asWater } from '../src/family/favours';

const NOW = Date.UTC(2026, 5, 3, 12);
const DAY = 86_400_000;
const card: PetCard = { name: 'LUNA', stage: 'adult', teenForm: null, form: 'good', plant: { seed: 'berry', growth: 2, day: 20600 } };
let env: Env;
beforeEach(() => { env = { DB: memoryDatabase() }; });

async function post<T>(path: string, body: unknown, token?: string, now = NOW) {
  const headers: Record<string, string> = { 'CF-Connecting-IP': '1.2.3.4', ...(token && { Authorization: `Bearer ${token}` }) };
  const reply = await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers }), env, now);
  return { status: reply.status, body: await reply.json() as T };
}
const create = async (nick: string) => (await post<JoinReply>('/create', { nick, card, scores: [] })).body;
const code = async (token: string, now = NOW) => (await post<FriendCode>('/friend/code', {}, token, now)).body.code;
const add = (token: string, text: string, now = NOW) => post<{ view: FamilyView; friend: string; error?: string }>('/friend/add', { code: text }, token, now);
const sync = async (token: string, changes: object = {}, now = NOW) => (await post<{ view: FamilyView }>('/sync', { card, scores: [], visits: [], taken: [], version: 4, ...changes }, token, now)).body.view;
const ids = (view: FamilyView) => view.friends!.map((m) => m.id);

it('makes friends across families with a code that works once', async () => {
  const [a, b, c] = [await create('ÄITI'), await create('VILLE'), await create('NOORA')];
  const text = await code(a.token);
  expect(text).toMatch(/^[A-Z0-9]{10}$/);
  const { body } = await add(b.token, ` ${text.slice(0, 5).toLowerCase()}-${text.slice(5)}`);
  expect(isView(body.view)).toBe(true);
  expect(ids(body.view)).toEqual([a.view.me]);
  expect(body.view.members).toHaveLength(1); // not a relative
  expect(body.friend).toBe(a.view.me);
  expect(ids(await sync(a.token))).toEqual([b.view.me]);
  expect((await add(c.token, text)).body.error).toBe('bad-friend-code');
});

it('refuses old, replaced and own codes, and relatives', async () => {
  const [a, b] = [await create('ÄITI'), await create('VILLE')];
  const first = await code(a.token);
  const second = await code(a.token);
  expect((await add(b.token, first)).status).toBe(404);
  expect((await add(a.token, second)).status).toBe(404);
  expect((await add(b.token, second, NOW + FRIEND_CODE_DAYS * DAY + 1)).status).toBe(404);
  const mummo = (await post<JoinReply>('/join', { code: a.view.code, nick: 'MUMMO', card, scores: [] })).body;
  expect((await add(mummo.token, second)).status).toBe(404);
  expect((await add(b.token, '')).status).toBe(404);
  expect((await post('/friend/code', {}, 'x'.repeat(30))).status).toBeGreaterThanOrEqual(400);
  expect((await add(b.token, second)).status).toBe(200);
});

it('lets friends write and play, but not strangers, nor look after pets', async () => {
  const [a, b, c] = [await create('ÄITI'), await create('VILLE'), await create('NOORA')];
  await add(b.token, await code(a.token));
  const all = { visits: [{ id: 'visit-0001', to: a.view.me, kind: 'play' }], cards: [{ id: 'card-00001', to: a.view.me, text: 'hug' }], duels: [{ id: 'duel-00001', to: a.view.me, board: 'catch', seed: 5, score: 4 }] };
  await sync(b.token, all);
  await sync(c.token, { visits: [{ ...all.visits[0], id: 'visit-0002' }], cards: [{ ...all.cards[0], id: 'card-00002' }] });
  const view = await sync(a.token);
  expect([view.inbox.length, view.cards!.length]).toEqual([1, 1]);
  expect(view.cards![0]!.from).toBe(b.view.me);
});

it('ends a friendship for both, with what was on its way', async () => {
  const [a, b] = [await create('ÄITI'), await create('VILLE')];
  await add(b.token, await code(a.token));
  await sync(b.token, { cards: [{ id: 'card-00001', to: a.view.me, text: 'hug' }] });
  const { body } = await post<{ view: FamilyView }>('/friend/drop', { id: b.view.me }, a.token);
  expect(ids(body.view)).toEqual([]);
  expect(body.view.cards).toEqual([]);
  expect(ids(await sync(b.token))).toEqual([]);
  // Leaving the family ends them, too.
  await add(b.token, await code(a.token));
  await post('/leave', {}, a.token);
  expect(ids(await sync(b.token))).toEqual([]);
});

it('stops at thirty friends', async () => {
  const a = await create('ÄITI');
  const b = await create('VILLE');
  for (let i = 0; i < 30; i++) await env.DB.prepare('INSERT INTO friendships (one, two, at) VALUES (?, ?, 0)').bind(`!${i}`, a.view.me).first();
  expect((await add(b.token, await code(a.token))).body.error).toBe('too-many-friends');
});

it('passes on what grows in the garden, if it makes sense', async () => {
  const a = await create('ÄITI');
  expect(a.view.members[0]!.card.plant).toEqual(card.plant);
  for (const plant of [{ seed: 'berry', growth: -1, day: 3 }, { seed: 'berry', growth: 1.5, day: 3 }, { seed: 5, growth: 1, day: 3 }, null]) expect(isCard({ ...card, plant })).toBe(false);
  expect(favourIn(asWater('berry' as never))?.kind ?? null).toBe(favourIn('water:berry') ? 'water' : null);
  expect([favourIn('water:rocket'), favourIn('hug'), favourIn('gift:pike')]).toEqual([null, null, null]);
});

// --- The tournament ---

it('is held in the first whole week of every month', () => {
  const starts: string[] = [];
  for (let week = weekOf(Date.UTC(2026, 11, 24)); starts.length < 13; week++) if (isCupWeek(week)) starts.push(cupStart(week).toISOString().slice(0, 10));
  expect(starts.slice(0, 3)).toEqual(['2027-01-04', '2027-02-01', '2027-03-01']);
  expect(new Set(starts.map((s) => s.slice(0, 7))).size).toBe(13);
  for (const s of starts) {
    expect(new Date(s).getUTCDay()).toBe(1);
    expect(Number(s.slice(8))).toBeLessThanOrEqual(7);
    // The week in the game begins on that very Monday in Finland.
    expect(isCupWeek(weekOf(Date.parse(`${s}T00:30:00+02:00`)))).toBe(true);
    expect(isCupWeek(weekOf(Date.parse(`${s}T00:00:00+03:00`) - 3_600_000))).toBe(false);
  }
});

it('has three different games, and others the next month', () => {
  let week = latestCup(weekOf(NOW));
  for (let i = 0; i < 12; i++) {
    const games = cupGames(week);
    expect(new Set(games).size).toBe(3);
    const before = cupGames(latestCup(week - 1));
    expect(games.some((g) => before.includes(g))).toBe(false);
    week = latestCup(week - 1);
  }
});

it('gives points for places, shares ties, and has no winner without a rival', () => {
  const week = latestCup(weekOf(NOW));
  const [x, y, z] = cupGames(week);
  const row = (member: string, board: string, score: number) => ({ member, board, score }) as Cup['scores'][number];
  const scores = [row('a', x!, 10), row('b', x!, 10), row('c', x!, 5), row('d', x!, 1), row('a', y!, 3), row('b', z!, 3), row('c', z!, 0)];
  expect(Object.fromEntries(cupPoints(scores, week))).toEqual({ a: 10, b: 10, c: 2, d: 1 });
  expect(cupWinners(scores, week).sort()).toEqual(['a', 'b']);
  expect(cupWinners([row('a', x!, 10)], week)).toEqual([]);
  expect(cupWinners([], week)).toEqual([]);
});

it('keeps the results after the week, and only of its games', async () => {
  const a = await create('ÄITI');
  const start = latestCup(weekOf(NOW));
  const [game] = cupGames(start);
  await sync(a.token, { scores: [{ board: game, score: 7, at: NOW }, { board: 'rps', score: 3, at: NOW }] });
  await sync(a.token, { scores: [{ board: game, score: 99, at: NOW + 8 * DAY }] }, NOW + 8 * DAY);
  const { cup } = await sync(a.token, {}, NOW + 8 * DAY);
  expect(cup).toEqual({ week: start, scores: [{ member: a.view.me, board: game, score: 7 }] });
  expect((await sync(a.token, {}, NOW + 35 * DAY)).cup!.week).toBeGreaterThan(start);
});
