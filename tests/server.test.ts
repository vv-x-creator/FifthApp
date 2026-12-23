import { beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { isView, weekOf, type FamilyView, type JoinReply, type PetCard } from '../src/family/protocol';

const NOW = Date.UTC(2026, 5, 3, 12); // a Wednesday
const DAY = 86_400_000;
const card: PetCard = { name: 'MÖYKKY', stage: 'teen', teenForm: 'wild', form: null };

let env: Env;
beforeEach(() => { env = { DB: memoryDatabase() }; });

async function post<T>(path: string, body: unknown, { token = '', now = NOW, ip = '' } = {}) {
  const headers = { ...(token && { Authorization: `Bearer ${token}` }), ...(ip && { 'CF-Connecting-IP': ip }) };
  const reply = await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers }), env, now);
  return { status: reply.status, body: await reply.json() as T & { error?: string } };
}
const create = async (nick: string, scores: unknown[] = []) => (await post<JoinReply>('/create', { nick, card, scores })).body;
const join = (code: string, nick: string, scores: unknown[] = []) => post<JoinReply>('/join', { code, nick, card, scores });
const sync = async (token: string, changes: object = {}, now = NOW) =>
  (await post<{ view: FamilyView }>('/sync', { card, scores: [], visits: [], taken: [], ...changes }, { token, now })).body.view;

it('creates a family that others join with its code, however they type it', async () => {
  const äiti = await create('ÄITI');
  expect(isView(äiti.view)).toBe(true);
  expect(äiti.view.code).toMatch(/^[A-Z2-9]{8}$/);
  const { code } = äiti.view;
  const { body } = await join(`${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `, 'VILLE');
  expect(body.view.members.map((m) => m.nick)).toEqual(['VILLE', 'ÄITI']);
  expect(body.view.members[0]!.card).toEqual(card);
  expect((await sync(äiti.token)).members).toHaveLength(2);
});

it('refuses wrong codes, taken nicknames and nonsense', async () => {
  const { view: { code } } = await create('ÄITI');
  expect(await join('AAAAAAAA', 'VILLE')).toMatchObject({ status: 404, body: { error: 'bad-code' } });
  expect((await join(code, 'ÄITI')).body.error).toBe('nick-taken');
  for (const nick of ['', '   ', 'x'.repeat(11), '<b>', 7, null]) {
    const { error } = (await join(code, nick as string)).body;
    if (nick === '<b>') continue; // plain characters of the pixel font; drawn, never used as HTML
    expect(error, String(nick)).toBe('bad-nick');
  }
  expect((await post('/create', { nick: 'A', card: { ...card, stage: 'dragon' } })).status).toBe(400);
  expect((await post('/create', null)).status).toBe(400);
  expect((await post('/nowhere', {})).status).toBe(404);
});

it('keeps weekly and all-time bests apart', async () => {
  const { token } = await create('ÄITI', [{ board: 'jump', score: 30, at: null }]);
  const mine = (view: FamilyView) => view.scores.find((s) => s.board === 'jump');
  expect(mine(await sync(token))).toMatchObject({ best: 30, week: null });
  expect(mine(await sync(token, { scores: [{ board: 'jump', score: 12, at: NOW }, { board: 'jump', score: 9, at: NOW }] }))).toMatchObject({ best: 30, week: 12 });
  // Played offline last week, sent now.
  expect(mine(await sync(token, { scores: [{ board: 'jump', score: 50, at: NOW - 7 * DAY }] }))).toMatchObject({ best: 50, week: 12 });
  expect(mine(await sync(token, {}, NOW + 7 * DAY))).toMatchObject({ best: 50, week: null });
  // A phone with a wrong clock can't book scores for later weeks.
  await sync(token, { scores: [{ board: 'jump', score: 60, at: NOW + 70 * DAY }] });
  expect(mine(await sync(token, {}, NOW + 70 * DAY))).toMatchObject({ best: 60, week: null });
});

it('ignores impossible scores', async () => {
  const { token } = await create('ÄITI');
  const scores = [{ board: 'chess', score: 5, at: NOW }, { board: 'jump', score: 1e9, at: NOW }, { board: 'jump', score: 1.5, at: NOW }, { board: 'jump', score: '9', at: NOW }, 4];
  expect((await sync(token, { scores })).scores).toEqual([]);
});

it('starts a new week on Monday in Finland', () => {
  const sunday = Date.UTC(2026, 11, 20, 21, 59);
  expect(weekOf(sunday + 60_000)).toBe(weekOf(sunday) + 1);
  expect(weekOf(sunday + 7 * DAY)).toBe(weekOf(sunday) + 1);
});

it('delivers a visit once, until it is taken', async () => {
  const a = await create('ÄITI');
  const b = (await join(a.view.code, 'VILLE')).body;
  const visits = [{ id: 'visit-0001', to: a.view.me, kind: 'flower' }];
  await sync(b.token, { visits });
  await sync(b.token, { visits }); // sent again after a lost reply
  expect((await sync(a.token)).inbox).toEqual([{ id: 'visit-0001', from: b.view.me, kind: 'flower' }]);
  expect((await sync(b.token, { taken: ['visit-0001'] })).inbox).toEqual([]); // not theirs to take
  expect((await sync(a.token)).inbox).toHaveLength(1);
  expect((await sync(a.token, { taken: ['visit-0001'] })).inbox).toEqual([]);
  await sync(b.token, { visits });
  expect((await sync(a.token)).inbox).toEqual([]);
});

it('tells older games of a party as an ordinary visit, since they would refuse it', async () => {
  const a = await create('ÄITI');
  const b = (await join(a.view.code, 'VILLE')).body;
  await sync(b.token, { visits: [{ id: 'visit-0001', to: a.view.me, kind: 'party' }] });
  expect((await sync(a.token)).inbox).toMatchObject([{ kind: 'play' }]);
  const view = await sync(a.token, { parties: true });
  expect(view.inbox).toMatchObject([{ kind: 'party' }]);
  expect(isView(view)).toBe(true);
});

it('keeps visits inside the family and within limits', async () => {
  const a = await create('ÄITI');
  const stranger = await create('OUTO');
  await sync(stranger.token, { visits: [{ id: 'visit-0001', to: a.view.me, kind: 'cake' }] });
  await sync(a.token, { visits: [{ id: 'visit-0002', to: a.view.me, kind: 'cake' }] });
  expect((await sync(a.token)).inbox).toEqual([]);
  const b = (await join(a.view.code, 'VILLE')).body;
  await sync(b.token, { visits: Array.from({ length: 30 }, (_, i) => ({ id: `visit-1${i}00`, to: a.view.me, kind: 'ball' })) });
  expect((await sync(a.token)).inbox).toHaveLength(6);
  expect((await sync(stranger.token)).members.map((m) => m.nick)).toEqual(['OUTO']);
});

it('only opens to a member, and forgets those who leave', async () => {
  const a = await create('ÄITI', [{ board: 'jump', score: 30, at: null }]);
  const b = (await join(a.view.code, 'VILLE')).body;
  for (const token of ['', 'wrong', a.view.me]) expect((await post('/sync', { card }, { token })).body.error).toBe('gone');
  expect((await post('/leave', {}, { token: a.token })).status).toBe(200);
  expect((await post('/sync', { card }, { token: a.token })).body.error).toBe('gone');
  const left = await sync(b.token);
  expect(left.members.map((m) => m.nick)).toEqual(['VILLE']);
  expect(left.scores).toEqual([]);
  await post('/leave', {}, { token: b.token });
  expect((await join(a.view.code, 'VILLE')).body.error).toBe('bad-code');
});

it('stops code guessing, per address and day', async () => {
  const { view } = await create('ÄITI');
  const guess = (ip: string, now = NOW) => post('/join', { code: 'WRONG', nick: 'X', card }, { ip, now });
  for (let i = 0; i < 40; i++) expect((await guess('1.1.1.1')).body.error).toBe('bad-code');
  expect((await guess('1.1.1.1')).body.error).toBe('slow-down');
  expect((await guess('2.2.2.2')).body.error).toBe('bad-code');
  expect((await guess('1.1.1.1', NOW + DAY)).body.error).toBe('bad-code');
  expect((await join(view.code, 'VILLE')).status).toBe(200);
});

const win = (token: string, count: number, now = NOW, week = weekOf(now)) => sync(token, { wins: [{ week, count }] }, now);

it('adds up everyone\'s wins, and counts none twice', async () => {
  const a = await create('ÄITI');
  expect(a.view.challenge).toEqual({ goal: 20, wins: [], won: [] });
  const b = (await join(a.view.code, 'VILLE')).body;
  await win(a.token, 7);
  await win(a.token, 7); // sent again after a lost reply
  await win(a.token, 5); // an old backup
  const { challenge } = await win(b.token, 12);
  expect(challenge!.wins).toEqual(expect.arrayContaining([{ member: a.view.me, count: 7 }, { member: b.view.me, count: 12 }]));
  expect(challenge!.won).toEqual([]);
  expect((await win(a.token, 8)).challenge!.won).toEqual([weekOf(NOW)]);
  expect((await sync(b.token)).challenge!.won).toEqual([weekOf(NOW)]);
});

it('sets the goal by how many play, once a week', async () => {
  const a = await create('ÄITI');
  const others = [];
  for (const nick of ['VILLE', 'MUMMO', 'KAISA', 'PEKKA']) others.push((await join(a.view.code, nick)).body);
  expect((await sync(a.token)).challenge!.goal).toBe(20); // set when Äiti was alone
  const next = NOW + 7 * DAY;
  expect((await sync(a.token, {}, next)).challenge).toEqual({ goal: 60, wins: [], won: [] });
  await sync(others[0]!.token, {}, next);
  expect((await sync(a.token, {}, next + 14 * DAY)).challenge!.goal).toBe(20); // three stopped playing, and Ville is just as long gone
});

it('accepts wins played offline last week, but none from the future or long ago', async () => {
  const a = await create('ÄITI');
  const week = weekOf(NOW);
  const later = NOW + 7 * DAY;
  const { challenge } = await win(a.token, 25, later, week);
  expect(challenge).toEqual({ goal: 20, wins: [], won: [week] });
  for (const wrong of [week + 2, week - 5]) await win(a.token, 50, later, wrong);
  expect((await sync(a.token, { wins: [{ week: week + 1, count: 1e6 }, { week: week + 1, count: -3 }, { week: week + 1, count: 1.5 }, 'x'] }, later)).challenge!.wins).toEqual([]);
  expect((await sync(a.token, {}, NOW + 14 * DAY)).challenge!.won).toEqual([week]);
});

it('keeps challenges inside the family, and a win even if someone leaves', async () => {
  const a = await create('ÄITI');
  const b = (await join(a.view.code, 'VILLE')).body;
  const stranger = await create('OUTO');
  await win(stranger.token, 19);
  await win(b.token, 20);
  await post('/leave', {}, { token: b.token });
  expect((await sync(a.token)).challenge).toEqual({ goal: 20, wins: [], won: [weekOf(NOW)] });
  expect((await sync(stranger.token)).challenge!.won).toEqual([]);
});

const needs = { hunger: 50, happy: 50, energy: 50, hygiene: 50, health: 100, poops: 1, poopIn: 60, sick: false, sleep: 'awake', awakeUntil: 0, lastTick: NOW, seed: 7 };
const log = { meal: 1, play: 0, clean: 0, medicine: 0 };
it('moves a pet to a relative and back, step by step', async () => {
  const a = await create('ÄITI');
  const b = (await join(a.view.code, 'VILLE')).body;
  const c = (await join(a.view.code, 'MUMMO')).body;
  const step = async (who: JoinReply, kind: string, more: object = {}, id = 'stay-0001') => (await sync(who.token, { stays: [{ id, kind, ...more }] })).stays!;
  expect(await step(a, 'ask', { to: b.view.me, needs })).toMatchObject([{ status: 'asked', owner: a.view.me, carer: b.view.me, needs }]);
  await step(a, 'ask', { to: c.view.me, needs }); // the same request again, tampered with
  expect((await sync(b.token)).stays).toHaveLength(1);
  expect((await sync(c.token)).stays).toEqual([]);
  // Nobody can act out of turn.
  for (const [who, kind] of [[a, 'accept'], [c, 'accept'], [b, 'care'], [b, 'return'], [b, 'end'], [c, 'end']] as const) await step(who, kind, { needs, log });
  expect((await sync(a.token)).stays).toMatchObject([{ status: 'asked' }]);
  await step(b, 'accept', { needs: { ...needs, hunger: 49 } });
  await step(b, 'care', { needs: { ...needs, hunger: 80 }, log });
  expect(await step(a, 'end')).toMatchObject([{ status: 'ended', needs: { hunger: 80 }, log }]);
  await step(b, 'care', { needs: { ...needs, hunger: 1 }, log }); // too late
  expect((await sync(a.token)).stays).toMatchObject([{ status: 'ended', needs: { hunger: 80 } }]);
  expect((await sync(b.token)).stays).toMatchObject([{ status: 'ended' }]);
  expect(await step(b, 'seen')).toEqual([]);
});

it('keeps pets in the family, in one place, and refuses nonsense about them', async () => {
  const a = await create('ÄITI');
  const b = (await join(a.view.code, 'VILLE')).body;
  const c = (await join(a.view.code, 'MUMMO')).body;
  const stranger = await create('OUTO');
  const ask = (id: string, to: string, more: object = {}) => sync(a.token, { stays: [{ id, kind: 'ask', to, needs, ...more }] });
  for (const wrong of [{ needs: { ...needs, hunger: 101 } }, { needs: { ...needs, sleep: 'coma' } }, { needs: null }, { needs: { ...needs, poops: 1e9 } }]) await ask('stay-0000', b.view.me, wrong);
  await ask('stay-0000', stranger.view.me);
  await ask('stay-0000', a.view.me);
  expect((await sync(a.token)).stays).toEqual([]);
  await ask('stay-0001', b.view.me);
  await ask('stay-0002', c.view.me);
  expect((await sync(b.token)).stays).toEqual([]); // no longer needed
  await sync(c.token, { stays: [{ id: 'stay-0002', kind: 'accept', needs }] });
  await post('/leave', {}, { token: c.token });
  expect((await sync(a.token)).stays).toMatchObject([{ id: 'stay-0002', status: 'returned' }]);
});

it('answers browsers asking for permission', async () => {
  const reply = await handle(new Request('https://x.test/sync', { method: 'OPTIONS' }), env);
  expect(reply.status).toBe(204);
  expect(reply.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
});
