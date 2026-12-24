import {
  MAX_BACKUP, boardsOf, cupGames, FRIEND_CODE_DAYS, FRIEND_CODE_LENGTH, latestCup, STAY_AROUND_MS, ACTS_LAST_MS, isAct, DUEL_DAYS, isCardReport, isThrow, isWeekend, weekendOf, isCard, isDuelReport, isNick, isScore, isStayReport, isTaken, isVisit, isWins, weekOf,
  type Act, type Ball, type BoardEntry, type Card, type Cup, type Duel, type FriendCode, type HereReply, type DuelReport, type FamilyError, type FamilyView, type JoinReply, type Mail, type PetCard, type ScoreReport, type Stay, type StayReport, type ThrowReport,
} from '../src/family/protocol.ts';
import { familyNews, newsOfJoining, newsOfPet, newsOfScores } from './news.ts';
import { changeYard, leaveYard, readYard } from './yard.ts';
import { changeStory, leaveStory, readStory } from './story.ts';
import { changeWall, dropDrawings, leaveWall, readWall } from './wall.ts';
import { dropBirthdayNotes, forgetBirthdays, frameOf, judgeContest, leaveContests, planBirthdays, saveBirthday } from './contest.ts';
import { weatherIn } from './weather.ts';
import { dropBackup, readBackup, saveBackup } from './backup.ts';
import { deliver, dropNews, forgetPhone, publicKey, savePhone, tellAboutBalls, tellAboutCards, tellAboutChallenge, tellAboutDuels, tellAboutStays, tellAboutVisits, tellAboutStory, tellAboutWall, dropStoryNotes, dropWallNotes, unlinkPhones } from './notify.ts';

/** The parts of Cloudflare's D1 database used here, so tests can run on plain SQLite. */
export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
}
export interface Database {
  prepare(sql: string): Statement;
  /** Runs all of them, or none. */
  batch(statements: Statement[]): Promise<unknown>;
}
export interface Env {
  DB: Database;
  /** Stands in for sending notifications, in tests and on your own computer. */
  send?: typeof fetch;
  /** The same for asking about the weather. */
  weather?: typeof fetch;
}

const DAY = 86_400_000;
const MAX_MEMBERS = 30;
const MAX_FRIENDS = 30;
const MAX_BODY = 20_000;
const MAX_ITEMS = 60;
const TRIES_PER_DAY = 40;
/** Visits from one member to another per day. The game itself allows two. */
const VISITS_PER_DAY = 6;
const MAX_INBOX = 20;
/** Greetings from one member to another per day. */
const CARDS_PER_DAY = 10;
/** From one player within a few minutes. */
const MAX_ACTS = 30;
/** The weekly goal per relative who plays, and its limits. About a dozen wins is a visit with a few games on most days. */
const WINS_EACH = 12;
const MIN_GOAL = 20;
const MAX_GOAL = 200;
/** Games per relative for the weekend's work, and its limits. */
const PARTS_EACH = 6;
const MIN_PARTS = 10;
const MAX_PARTS = 90;
/** Wins from before this many weeks no longer count, so phones have time to deliver what was played offline. */
const LATE_WEEKS = 2;
const KEEP_WEEKS = 10;
/** No letters or digits that look alike. 8 of these can't be guessed. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

class Refusal extends Error {
  readonly code: FamilyError;
  readonly status: number;
  constructor(code: FamilyError, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const HEADERS = {
  // Anyone may ask: there are no cookies, and only a member's secret token opens anything.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });

/** Whether two members are in the same family, or friends. The family is that of one of them. */
const knows = (a: string, b: string, family: string) =>
  `((SELECT COUNT(*) FROM members WHERE id IN (${a}, ${b}) AND family = ${family}) = 2
    OR EXISTS (SELECT 1 FROM friendships WHERE one = MIN(${a}, ${b}) AND two = MAX(${a}, ${b})))`;

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newCode(length = 8): string {
  let code = '';
  while (code.length < length) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // Skip the uneven end of the range, so that every letter is equally likely.
    if (byte! < 256 - (256 % ALPHABET.length)) code += ALPHABET[byte! % ALPHABET.length];
  }
  return code;
}
const tidyCode = (code: unknown) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function handle(request: Request, env: Env, now = Date.now()): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
  if (request.method !== 'POST') return json({ ok: true });
  try {
    const { pathname } = new URL(request.url);
    const text = await request.text();
    // A copy of a whole game is the only thing that takes up any room.
    if (text.length > (pathname === '/backup' ? MAX_BACKUP : MAX_BODY)) throw new Refusal('bad-request', 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Refusal('bad-request');
    }
    if (typeof body !== 'object' || body === null) throw new Refusal('bad-request');
    switch (pathname) {
      case '/create': return json(await join(request, env.DB, body, now, true));
      case '/join': return json(await join(request, env.DB, body, now, false));
      case '/sync': return json(await sync(request, env.DB, body, now));
      case '/news': return json(await familyNews(env.DB, await whoIs(request, env.DB), now));
      case '/wall': {
        const me = await whoIs(request, env.DB);
        const change = await answer(changeWall(env.DB, me, body, now));
        if (change === 'too-many') throw new Refusal('slow-down', 429);
        await env.DB.batch([dropWallNotes(env.DB, me.id)]);
        if (change.posted) await tellAboutWall(env.DB, me, now);
        return json(await readWall(env.DB, me, now));
      }
      case '/story': {
        const me = await whoIs(request, env.DB);
        const change = await answer(changeStory(env.DB, me, body, now));
        await env.DB.batch([dropStoryNotes(env.DB, me.id)]);
        if (change === 'added' || change === 'finished') await tellAboutStory(env.DB, me, change === 'finished', now);
        return json({ ...await readStory(env.DB, me), ...(change === 'late' && { late: true }) });
      }
      case '/yard': {
        const me = await whoIs(request, env.DB);
        await answer(changeYard(env.DB, me, body, now));
        return json(await readYard(env.DB, me, now));
      }
      case '/weather': return json(await answer(weatherIn(env, body.town, now)));
      case '/here': return json(await here(request, env.DB, body, now));
      case '/friend/code': return json(await friendCode(request, env.DB, now));
      case '/friend/add': return json(await addFriend(request, env.DB, body, now));
      case '/friend/drop': return json(await dropFriend(request, env.DB, body, now));
      case '/key': return json(await publicKey(env.DB));
      case '/phone': {
        const id = await sha256(String((body.push as { endpoint?: unknown } | null)?.endpoint));
        // A membership that has ended is no reason to stop caring for the pet.
        const member = await whoIs(request, env.DB).then((me) => me.id, () => null);
        const saved = await savePhone(env, body, id, member, () => limitTries(request, env.DB, now), now);
        if (!saved) throw new Refusal('bad-request');
        return json(saved);
      }
      case '/phone/off':
        await env.DB.batch(forgetPhone(env.DB, await sha256(String(body.endpoint))));
        return json({ ok: true });
      case '/backup': return json(await answer(saveBackup(env.DB, body, () => limitTries(request, env.DB, now), now)));
      case '/restore': return json(await answer(readBackup(env.DB, body, () => limitTries(request, env.DB, now))));
      case '/backup/off': return json(await answer(dropBackup(env.DB, body)));
      case '/leave': return json(await leave(request, env.DB));
      default: return json({ error: 'bad-request' }, 404);
    }
  } catch (error) {
    if (error instanceof Refusal) return json({ error: error.code }, error.status);
    console.error(error);
    return json({ error: 'server' }, 500);
  }
}

/** Passes on what came of it, or refuses if the request made no sense. */
async function answer<T>(done: Promise<T | null>): Promise<T> {
  const result = await done;
  if (result === null) throw new Refusal('bad-request');
  return result;
}

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
  scheduled: (_event: unknown, env: Env) => deliver(env),
};

/** A list from the request, keeping only entries that make sense. */
const list = <T>(value: unknown, check: (item: unknown) => item is T): T[] =>
  Array.isArray(value) ? value.slice(0, MAX_ITEMS).filter(check) : [];

/** Rebuilt field by field, so nothing else a request holds is ever stored. */
const cardText = ({ name, stage, teenForm, form, away, worn, home, traits, hobby, act, yard, plant }: PetCard) =>
  JSON.stringify({ name, stage, teenForm, form, ...(away && { away }), ...(worn?.length && { worn }), ...(home?.length && { home }), ...(traits?.length && { traits }), ...(hobby && { hobby }), ...(act && { act }), ...(yard?.length && { yard }), ...(plant && { plant: { seed: plant.seed, growth: plant.growth, day: plant.day } }) });

async function limitTries(request: Request, db: Database, now: number): Promise<void> {
  const address = request.headers.get('CF-Connecting-IP');
  if (!address) return; // not on Cloudflare
  const day = Math.floor(now / DAY);
  // Changes daily, and yesterday's are deleted: the address itself is never stored.
  const who = await sha256(`${day}:${address}`);
  await db.batch([
    db.prepare('DELETE FROM tries WHERE day < ?').bind(day),
    db.prepare('INSERT INTO tries (who, day, count) VALUES (?, ?, 1) ON CONFLICT (who) DO UPDATE SET count = count + 1').bind(who, day),
  ]);
  const row = await db.prepare('SELECT count FROM tries WHERE who = ?').bind(who).first<{ count: number }>();
  if (row && row.count > TRIES_PER_DAY) throw new Refusal('slow-down', 429);
}

async function join(request: Request, db: Database, body: Record<string, unknown>, now: number, create: boolean): Promise<JoinReply> {
  const { nick, card } = body;
  if (!isNick(nick)) throw new Refusal('bad-nick');
  if (!isCard(card)) throw new Refusal('bad-request');
  await limitTries(request, db, now);

  const statements: Statement[] = [];
  let family: { id: string; code: string };
  if (create) {
    family = { id: crypto.randomUUID(), code: newCode() };
    statements.push(db.prepare('INSERT INTO families (id, code, created) VALUES (?, ?, ?)').bind(family.id, family.code, now));
  } else {
    const found = await db.prepare('SELECT id, code FROM families WHERE code = ?').bind(tidyCode(body.code)).first<{ id: string; code: string }>();
    if (!found) throw new Refusal('bad-code', 404);
    family = found;
    const { results } = await db.prepare('SELECT nick FROM members WHERE family = ?').bind(family.id).all<{ nick: string }>();
    if (results.length >= MAX_MEMBERS) throw new Refusal('full', 409);
    if (results.some((m) => m.nick === nick.trim())) throw new Refusal('nick-taken', 409);
  }

  const id = crypto.randomUUID();
  const token = crypto.randomUUID() + crypto.randomUUID();
  statements.push(
    db.prepare('INSERT INTO members (id, family, nick, token_hash, card, seen) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, family.id, nick.trim(), await sha256(token), cardText(card), now),
    ...saveScores(db, id, list(body.scores, isScore), now),
    ...judgeChallenge(db, family.id, now),
    ...(create ? [] : [newsOfJoining(db, { id, family: family.id }, now)]),
  );
  await db.batch(statements);
  return { token, view: await look(db, { id, family: family.id, code: family.code }, now, body) };
}

interface Me { id: string; family: string; code: string }

async function whoIs(request: Request, db: Database): Promise<Me> {
  const token = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  const me = token && await db.prepare(
    'SELECT members.id, family, code FROM members JOIN families ON families.id = family WHERE token_hash = ?',
  ).bind(await sha256(token)).first<Me>();
  if (!me) throw new Refusal('gone', 401);
  return me;
}

function saveScores(db: Database, member: string, scores: ScoreReport[], now: number): Statement[] {
  return scores.map(({ board, score, at }) => {
    // A score played offline counts for the week it was played in, within reason.
    const week = at !== null && at > now - 21 * DAY ? weekOf(Math.min(at, now)) : 0;
    return db.prepare(
      'INSERT INTO scores (member, board, week, score) VALUES (?, ?, ?, ?) ON CONFLICT (member, board, week) DO UPDATE SET score = MAX(score, excluded.score)',
    ).bind(member, board, week, score);
  });
}

/** Sets this week's goal if there is none yet, and marks the goals that have been reached. */
function judgeChallenge(db: Database, family: string, now: number): Statement[] {
  const week = weekOf(now);
  return [
    // The goal stays the same all week, so that a newcomer is only ever a help.
    db.prepare(
      `INSERT OR IGNORE INTO challenges (family, week, goal)
       SELECT ?1, ?2, MIN(${MAX_GOAL}, MAX(${MIN_GOAL}, ${WINS_EACH} * COUNT(*))) FROM members WHERE family = ?1 AND seen > ?3`,
    ).bind(family, week, now - 14 * DAY),
    db.prepare(
      `UPDATE challenges SET done = ?1 WHERE family = ?2 AND done IS NULL AND week >= ?3 AND goal <= (
         SELECT COALESCE(SUM(count), 0) FROM wins WHERE week = challenges.week AND member IN (SELECT id FROM members WHERE family = ?2))`,
    ).bind(now, family, week - LATE_WEEKS),
  ];
}

/** The same for the weekend's work: a goal is set when it begins, or when the first late games of it arrive. */
function judgeWeekends(db: Database, family: string, weeks: number[], now: number): Statement[] {
  return [
    ...weeks.map((week) => db.prepare(
      `INSERT OR IGNORE INTO weekends (family, week, goal)
       SELECT ?1, ?2, MIN(${MAX_PARTS}, MAX(${MIN_PARTS}, ${PARTS_EACH} * COUNT(*))) FROM members WHERE family = ?1 AND seen > ?3`,
    ).bind(family, week, now - 14 * DAY)),
    db.prepare(
      `UPDATE weekends SET done = ?1 WHERE family = ?2 AND done IS NULL AND week >= ?3 AND goal <= (
         SELECT COALESCE(SUM(count), 0) FROM parts WHERE week = weekends.week AND member IN (SELECT id FROM members WHERE family = ?2))`,
    ).bind(now, family, weekOf(now) - LATE_WEEKS),
  ];
}

const NO_CARE = JSON.stringify({ meal: 0, play: 0, clean: 0, medicine: 0 });
/** Rebuilt field by field, like cards. */
const needsText = ({ hunger, happy, energy, hygiene, health, poops, poopIn, sick, sleep, awakeUntil, lastTick, seed }: NonNullable<StayReport['needs']>) =>
  JSON.stringify({ hunger, happy, energy, hygiene, health, poops, poopIn, sick, sleep, awakeUntil, lastTick, seed });
const logText = ({ meal, play, clean, medicine }: NonNullable<StayReport['log']>) => JSON.stringify({ meal, play, clean, medicine });

/** Each step only works for the right person and at the right time, so repeats and latecomers change nothing. */
function moveStay(db: Database, me: Me, { id, kind, to, needs, log }: StayReport, now: number): Statement[] {
  const carerStep = (status: string, from: string) => db.prepare(
    'UPDATE stays SET status = ?, at = ?, needs = COALESCE(?, needs), log = COALESCE(?, log) WHERE id = ? AND carer = ? AND status = ?',
  ).bind(status, now, needs ? needsText(needs) : null, log ? logText(log) : null, id, me.id, from);
  switch (kind) {
    case 'ask': return [
      // One pet can only be in one place.
      db.prepare(
        "UPDATE stays SET status = CASE status WHEN 'asked' THEN 'cancelled' ELSE 'ended' END, at = ? WHERE owner = ? AND id <> ? AND status IN ('asked', 'caring')",
      ).bind(now, me.id, id),
      db.prepare(
        `INSERT OR IGNORE INTO stays (id, owner, carer, status, at, needs, log)
         SELECT ?1, ?2, ?3, 'asked', ?4, ?5, ?6 WHERE ?2 <> ?3 AND EXISTS (SELECT 1 FROM members WHERE id = ?3 AND family = ?7)`,
      ).bind(id, me.id, to!, now, needsText(needs!), NO_CARE, me.family),
    ];
    case 'end': return [db.prepare(
      "UPDATE stays SET status = CASE status WHEN 'asked' THEN 'cancelled' ELSE 'ended' END, at = ? WHERE id = ? AND owner = ? AND status IN ('asked', 'caring')",
    ).bind(now, id, me.id)];
    case 'accept': return [carerStep('caring', 'asked')];
    case 'decline': return [carerStep('declined', 'asked')];
    case 'care': return [carerStep('caring', 'caring')];
    case 'return': return [carerStep('returned', 'caring')];
    case 'seen': return [db.prepare('UPDATE stays SET seen = 1 WHERE id = ? AND carer = ?').bind(id, me.id)];
  }
}

/** Like stays: repeats and latecomers change nothing. One contest at a time from one member to another. */
function moveDuel(db: Database, me: Me, duel: DuelReport, now: number): Statement {
  switch (duel.kind) {
    case 'ask': return db.prepare(
      `INSERT OR IGNORE INTO duels (id, sender, receiver, game, score, at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE ?2 <> ?3 AND ${knows('?2', '?3', '?7')}
         AND NOT EXISTS (SELECT 1 FROM duels WHERE sender = ?2 AND receiver = ?3 AND answer IS NULL AND at > ?8)`,
    ).bind(duel.id, me.id, duel.to, duel.game, duel.score, now, me.family, now - DUEL_DAYS * DAY);
    // Whoever played a last-minute round offline still gets to tell.
    case 'answer': return db.prepare('UPDATE duels SET answer = ?, answered = ? WHERE id = ? AND receiver = ? AND answer IS NULL').bind(duel.score, now, duel.id, me.id);
    case 'seen': return db.prepare('UPDATE duels SET seen = 1 WHERE id = ? AND sender = ? AND answer IS NOT NULL').bind(duel.id, me.id);
  }
}

/** The pair's ids in order, so that it has one ball whoever throws it. */
const pair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

/** Only works for the one whose turn it is, and once. Anyone may throw the first one. */
function throwBall(db: Database, me: Me, { to, moves, hit }: ThrowReport, now: number): Statement {
  const [one, two] = pair(me.id, to);
  if (moves === 0) return db.prepare(
    `INSERT OR IGNORE INTO balls (one, two, turn, count, best, moves, at)
     SELECT ?1, ?2, ?3, 1, 1, 1, ?4 WHERE ?1 <> ?2 AND ${knows('?1', '?2', '?5')}`,
  ).bind(one, two, to, now, me.family);
  // A missed ball is picked up and thrown again, from the start.
  return db.prepare(
    `UPDATE balls SET turn = ?1, count = CASE ?2 WHEN 1 THEN count + 1 ELSE 1 END, best = CASE ?2 WHEN 1 THEN MAX(best, count + 1) ELSE best END,
       moves = moves + 1, at = ?3 WHERE one = ?4 AND two = ?5 AND turn = ?6 AND moves = ?7`,
  ).bind(to, hit ? 1 : 0, now, one, two, me.id, moves);
}

/** Phones ask this every few seconds, so it's kept light, and writes only for someone on a visit. */
async function here(request: Request, db: Database, { host, acts }: Record<string, unknown>, now: number): Promise<HereReply> {
  const me = await whoIs(request, db);
  if (isTaken(host)) await db.batch([db.prepare(
    `INSERT INTO presence (member, host, at) SELECT ?1, ?2, ?3 WHERE ?1 <> ?2 AND ${knows('?1', '?2', '?4')}
     ON CONFLICT (member) DO UPDATE SET host = excluded.host, at = excluded.at`,
  ).bind(me.id, host, now, me.family)]);
  const done = list(acts, isAct);
  if (done.length) await db.batch([
    db.prepare('DELETE FROM acts WHERE sender = ? AND at < ?').bind(me.id, now - ACTS_LAST_MS),
    ...done.map(({ id, to, kind }) => db.prepare(
      `INSERT OR IGNORE INTO acts (id, sender, receiver, kind, at) SELECT ?1, ?2, ?3, ?4, ?5
       WHERE ?2 <> ?3 AND ${knows('?2', '?3', '?6')} AND (SELECT COUNT(*) FROM acts WHERE sender = ?2) < ${MAX_ACTS}`,
    ).bind(id, me.id, to, kind, now, me.family)),
  ]);
  const [guests, mail, seen, wall] = await Promise.all([
    db.prepare('SELECT member AS id FROM presence WHERE host = ? AND at > ?').bind(me.id, now - STAY_AROUND_MS).all<{ id: string }>(),
    db.prepare(
      'SELECT id FROM (SELECT id FROM visits WHERE receiver = ?1 AND taken = 0 UNION ALL SELECT id FROM cards WHERE receiver = ?1 AND taken = 0) LIMIT 50',
    ).bind(me.id).all<{ id: string }>(),
    db.prepare('SELECT id, sender AS "from", kind FROM acts WHERE receiver = ? AND at > ? ORDER BY at').bind(me.id, now - ACTS_LAST_MS).all<Act>(),
    db.prepare('SELECT (SELECT MAX(at) FROM wall WHERE family = ?1 AND member <> ?2) AS at, (SELECT MAX(at) FROM pages WHERE family = ?1 AND member <> ?2) AS story')
      .bind(me.family, me.id).first<{ at: number | null; story: number | null }>(),
  ]);
  return { wall: wall?.at ?? 0, story: wall?.story ?? 0, acts: seen.results.map((act) => ({ ...act })), guests: guests.results.map((g) => g.id), mail: mail.results.map((m) => m.id) };
}

/** A fresh code to give to a friend. The one before stops working. */
async function friendCode(request: Request, db: Database, now: number): Promise<FriendCode> {
  const me = await whoIs(request, db);
  await limitTries(request, db, now);
  const code = newCode(FRIEND_CODE_LENGTH);
  await db.batch([
    db.prepare('DELETE FROM friend_codes WHERE at < ?').bind(now - FRIEND_CODE_DAYS * DAY),
    db.prepare('INSERT OR REPLACE INTO friend_codes (member, code, at) VALUES (?, ?, ?)').bind(me.id, code, now),
  ]);
  return { code };
}

const countFriends = async (db: Database, member: string) =>
  (await db.prepare('SELECT COUNT(*) AS n FROM friendships WHERE one = ?1 OR two = ?1').bind(member).first<{ n: number }>())!.n;

async function addFriend(request: Request, db: Database, body: Record<string, unknown>, now: number): Promise<{ view: FamilyView; friend: string }> {
  const me = await whoIs(request, db);
  await limitTries(request, db, now);
  const code = tidyCode(body.code);
  const friend = await db.prepare(
    'SELECT members.id AS id, family FROM friend_codes JOIN members ON members.id = member WHERE code = ? AND at > ?',
  ).bind(code, now - FRIEND_CODE_DAYS * DAY).first<{ id: string; family: string }>();
  // Relatives know each other already.
  if (!friend || friend.family === me.family) throw new Refusal('bad-friend-code', 404);
  if (await countFriends(db, me.id) >= MAX_FRIENDS || await countFriends(db, friend.id) >= MAX_FRIENDS) throw new Refusal('too-many-friends', 409);
  const [one, two] = pair(me.id, friend.id);
  await db.batch([
    // Only if the code is still there: two people may be typing it at once.
    db.prepare('INSERT OR IGNORE INTO friendships (one, two, at) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM friend_codes WHERE code = ?)').bind(one, two, now, code),
    db.prepare('DELETE FROM friend_codes WHERE code = ?').bind(code),
  ]);
  if (!await db.prepare('SELECT 1 AS n FROM friendships WHERE one = ? AND two = ?').bind(one, two).first()) throw new Refusal('bad-friend-code', 404);
  return { view: await look(db, me, now, body), friend: friend.id };
}

/** Either one can end it, and then nothing is left between them. */
async function dropFriend(request: Request, db: Database, body: Record<string, unknown>, now: number): Promise<{ view: FamilyView }> {
  const me = await whoIs(request, db);
  const [one, two] = pair(me.id, String(body.id));
  const friends = await db.prepare('SELECT 1 AS n FROM friendships WHERE one = ? AND two = ?').bind(one, two).first();
  const family = await db.prepare('SELECT 1 AS n FROM members WHERE id = ? AND family = ?').bind(String(body.id), me.family).first();
  if (friends) await db.batch([
    db.prepare('DELETE FROM friendships WHERE one = ? AND two = ?').bind(one, two),
    ...(family ? [] : [
      db.prepare('DELETE FROM presence WHERE (member = ?1 AND host = ?2) OR (member = ?2 AND host = ?1)').bind(one, two),
      ...['visits', 'cards', 'duels'].map((table) => db.prepare(`DELETE FROM ${table} WHERE (sender = ?1 AND receiver = ?2) OR (sender = ?2 AND receiver = ?1)`).bind(one, two)),
      db.prepare('DELETE FROM balls WHERE one = ? AND two = ?').bind(one, two),
    ]),
  ]);
  return { view: await look(db, me, now, body) };
}

/** Takes in what a member did since last time, and tells them how the family is doing. */
async function sync(request: Request, db: Database, body: Record<string, unknown>, now: number): Promise<{ view: FamilyView }> {
  const me = await whoIs(request, db);
  const week = weekOf(now);
  const stays = list(body.stays, isStayReport);
  const duels = list(body.duels, isDuelReport);
  const cards = list(body.cards, isCardReport);
  const throws = list(body.throws, isThrow);
  const recent = (w: { week: number }) => w.week <= week && w.week >= week - LATE_WEEKS;
  const parts = list(body.parts, isWins).filter((w) => recent(w) && weekendOf(w.week));
  const working = [...new Set([...parts.map((w) => w.week), ...(weekendOf(week) && isWeekend(now) ? [week] : [])])];
  if (!isCard(body.card)) throw new Refusal('bad-request');
  const before = await db.prepare('SELECT card, birthdays.day AS birthday FROM members LEFT JOIN birthdays ON member = id WHERE id = ?').bind(me.id).first<{ card: string; birthday: string | null }>();
  const scores = list(body.scores, isScore);
  await db.batch([
    ...(before ? newsOfPet(db, me, JSON.parse(before.card) as PetCard, body.card, now) : []),
    ...newsOfScores(db, me, scores, now),
    ...saveBirthday(db, me.id, before?.birthday ?? null, body.birthday),
    judgeContest(db, me.family, now),
    db.prepare('UPDATE members SET card = ?, seen = ? WHERE id = ?').bind(cardText(body.card), now, me.id),
    ...saveScores(db, me.id, scores, now),
    ...list(body.wins, isWins).filter(recent).map(({ week, count }) => db.prepare(
      'INSERT INTO wins (member, week, count) VALUES (?, ?, ?) ON CONFLICT (member, week) DO UPDATE SET count = MAX(count, excluded.count)',
    ).bind(me.id, week, count)),
    db.prepare('DELETE FROM wins WHERE member = ? AND week < ?').bind(me.id, week - KEEP_WEEKS),
    ...judgeChallenge(db, me.family, now),
    ...parts.map(({ week, count }) => db.prepare(
      'INSERT INTO parts (member, week, count) VALUES (?, ?, ?) ON CONFLICT (member, week) DO UPDATE SET count = MAX(count, excluded.count)',
    ).bind(me.id, week, count)),
    db.prepare('DELETE FROM parts WHERE member = ? AND week < ?').bind(me.id, week - KEEP_WEEKS),
    ...judgeWeekends(db, me.family, working, now),
    // Only within the family, not to oneself, and not without end. Sending the same visit twice changes nothing.
    ...list(body.visits, isVisit).map(({ id, to, kind }) => db.prepare(
      `INSERT OR IGNORE INTO visits (id, sender, receiver, kind, at)
       SELECT ?1, ?2, ?3, ?4, ?5
       WHERE ?2 <> ?3 AND ${knows('?2', '?3', '?6')}
         AND (SELECT COUNT(*) FROM visits WHERE sender = ?2 AND receiver = ?3 AND at > ?7) < ?8`,
    ).bind(id, me.id, to, kind, now, me.family, now - DAY, VISITS_PER_DAY)),
    ...list(body.taken, isTaken).flatMap((id) => ['visits', 'cards'].map((table) => db.prepare(`UPDATE ${table} SET taken = 1 WHERE id = ? AND receiver = ?`).bind(id, me.id))),
    ...cards.map(({ id, to, text }) => db.prepare(
      `INSERT OR IGNORE INTO cards (id, sender, receiver, text, at)
       SELECT ?1, ?2, ?3, ?4, ?5
       WHERE ?2 <> ?3 AND ${knows('?2', '?3', '?6')}
         AND (SELECT COUNT(*) FROM cards WHERE sender = ?2 AND receiver = ?3 AND at > ?7) < ?8`,
    ).bind(id, me.id, to, text, now, me.family, now - DAY, CARDS_PER_DAY)),
    ...cards.filter(({ art }) => art).map(({ id, art }) => db.prepare('INSERT OR IGNORE INTO drawings (id, art) SELECT id, ?1 FROM cards WHERE id = ?2 AND sender = ?3 AND taken = 0').bind(art!, id, me.id)),
    db.prepare('DELETE FROM cards WHERE receiver = ? AND at < ?').bind(me.id, now - 60 * DAY),
    ...throws.map((thrown) => throwBall(db, me, thrown, now)),
    ...stays.flatMap((stay) => moveStay(db, me, stay, now)),
    ...duels.map((duel) => moveDuel(db, me, duel, now)),
    db.prepare('DELETE FROM duels WHERE (sender = ?1 OR receiver = ?1) AND at < ?2').bind(me.id, now - 60 * DAY),
    db.prepare("DELETE FROM stays WHERE owner = ? AND at < ? AND status NOT IN ('asked', 'caring')").bind(me.id, now - 60 * DAY),
    db.prepare('DELETE FROM visits WHERE receiver = ? AND at < ?').bind(me.id, now - 60 * DAY),
    dropNews(db, me.id),
  ]);
  await tellAboutChallenge(db, me, now, 'challenge');
  await tellAboutChallenge(db, me, now, 'weekend');
  await planBirthdays(db, me, now);
  if (stays.length) await tellAboutStays(db, me.id, stays, now);
  if (duels.length) await tellAboutDuels(db, me.id, duels, now);
  if (cards.length) await tellAboutCards(db, me.id, now);
  if (throws.length) await tellAboutBalls(db, me.id, now);
  if (Array.isArray(body.visits) && body.visits.length) await tellAboutVisits(db, me.id, now);
  return { view: await look(db, me, now, body) };
}

async function look(db: Database, me: Me, now: number, asked: Record<string, unknown>): Promise<FamilyView> {
  // Games refuse a view with anything in it that they don't know.
  const version = typeof asked.version === 'number' ? asked.version : 0;
  const parties = asked.parties === true || version >= 2;
  const week = weekOf(now);
  const members = await db.prepare('SELECT id, nick, card, birthdays.day AS birthday FROM members LEFT JOIN birthdays ON member = id WHERE family = ? ORDER BY nick').bind(me.family)
    .all<{ id: string; nick: string; card: string; birthday: string | null }>();
  const scores = await db.prepare(
    `SELECT member, board, MAX(score) AS best, MAX(CASE WHEN week = ? THEN score END) AS week
     FROM scores WHERE member IN (SELECT id FROM members WHERE family = ?) GROUP BY member, board`,
  ).bind(week, me.family).all<BoardEntry>();
  const inbox = await db.prepare(
    `SELECT id, sender AS "from", kind FROM visits WHERE receiver = ? AND taken = 0
     AND sender IN (SELECT id FROM members) ORDER BY at LIMIT ?`,
  ).bind(me.id, MAX_INBOX).all<Mail>();
  const goal = await db.prepare('SELECT goal FROM challenges WHERE family = ? AND week = ?').bind(me.family, week).first<{ goal: number }>();
  const wins = await db.prepare('SELECT member, count FROM wins WHERE week = ? AND member IN (SELECT id FROM members WHERE family = ?)').bind(week, me.family)
    .all<{ member: string; count: number }>();
  const won = await db.prepare('SELECT week FROM challenges WHERE family = ? AND done IS NOT NULL AND week > ? ORDER BY week').bind(me.family, week - KEEP_WEEKS)
    .all<{ week: number }>();
  const work = await db.prepare('SELECT goal FROM weekends WHERE family = ? AND week = ?').bind(me.family, week).first<{ goal: number }>();
  const parts = await db.prepare('SELECT member, count FROM parts WHERE week = ? AND member IN (SELECT id FROM members WHERE family = ?)').bind(week, me.family)
    .all<{ member: string; count: number }>();
  const built = await db.prepare('SELECT week FROM weekends WHERE family = ? AND done IS NOT NULL AND week > ? ORDER BY week').bind(me.family, week - KEEP_WEEKS)
    .all<{ week: number }>();
  // One's own latest, and those in one's care until the thanks have been seen.
  const stays = await db.prepare(
    `SELECT id, owner, carer, status, at, needs, log FROM stays
     WHERE id = (SELECT id FROM stays WHERE owner = ?1 AND status <> 'cancelled' ORDER BY at DESC LIMIT 1)
       OR (carer = ?1 AND seen = 0 AND status IN ('asked', 'caring', 'ended')) ORDER BY at`,
  ).bind(me.id).all<Omit<Stay, 'needs' | 'log'> & { needs: string; log: string }>();
  const duels = await db.prepare(
    `SELECT id, sender AS "from", receiver AS "to", game, score, answer FROM duels
     WHERE sender IN (SELECT id FROM members) AND receiver IN (SELECT id FROM members)
       AND ((?1 IN (sender, receiver) AND answer IS NULL AND at > ?2) OR (sender = ?1 AND answer IS NOT NULL AND seen = 0)) ORDER BY at, id`,
  ).bind(me.id, now - DUEL_DAYS * DAY).all<Duel>();
  const cards = await db.prepare(
    `SELECT id, sender AS "from", text, (SELECT art FROM drawings WHERE drawings.id = cards.id) AS art FROM cards WHERE receiver = ? AND taken = 0
     AND sender IN (SELECT id FROM members) ORDER BY at LIMIT ?`,
  ).bind(me.id, MAX_INBOX).all<Omit<Card, 'art'> & { art: string | null }>();
  const balls = await db.prepare(
    `SELECT CASE one WHEN ?1 THEN two ELSE one END AS "with", turn, count, best, moves FROM balls WHERE ?1 IN (one, two) ORDER BY at`,
  ).bind(me.id).all<Omit<Ball, 'mine'> & { turn: string }>();
  const friends = await db.prepare(
    `SELECT id, nick, card FROM members WHERE family <> ?2 AND id IN (SELECT two FROM friendships WHERE one = ?1 UNION SELECT one FROM friendships WHERE two = ?1) ORDER BY nick`,
  ).bind(me.id, me.family).all<{ id: string; nick: string; card: string }>();
  const frame = await frameOf(db, me.family, now);
  const cupWeek = latestCup(week);
  const games = cupGames(cupWeek);
  const cup = await db.prepare(
    `SELECT member, board, score FROM scores WHERE week = ? AND board IN (?, ?, ?) AND member IN (SELECT id FROM members WHERE family = ?)`,
  ).bind(cupWeek, ...games, me.family).all<Cup['scores'][number]>();
  return {
    friends: friends.results.map((m) => ({ ...m, card: JSON.parse(m.card) as PetCard })),
    cup: { week: cupWeek, scores: cup.results.map((s) => ({ ...s })) },
    code: me.code, me: me.id, week,
    members: members.results.map(({ birthday, ...m }) => ({ ...m, card: JSON.parse(m.card) as PetCard, ...(birthday && { birthday }) })),
    ...(frame && { frame: { ...frame } }),
    scores: scores.results.filter(({ board }) => boardsOf(version).includes(board)).map((s) => ({ ...s })),
    inbox: inbox.results.map((m) => ({ ...m, kind: m.kind === 'party' && !parties ? 'play' : m.kind })),
    stays: stays.results.map((s) => ({ ...s, needs: JSON.parse(s.needs) as Stay['needs'], log: JSON.parse(s.log) as Stay['log'] })),
    duels: duels.results.map((d) => ({ ...d })),
    cards: cards.results.map(({ art, ...card }) => ({ ...card, ...(art && { art }) })),
    balls: balls.results.map(({ turn, ...ball }) => ({ ...ball, mine: turn === me.id })),
    weekend: { goal: work?.goal ?? null, parts: parts.results.map((w) => ({ ...w })), won: built.results.map((w) => w.week) },
    ...(goal && { challenge: { goal: goal.goal, wins: wins.results.map((w) => ({ ...w })), won: won.results.map((w) => w.week) } }),
  };
}

/** Forgets a member completely, and the family with its last member. */
async function leave(request: Request, db: Database): Promise<{ ok: true }> {
  const me = await whoIs(request, db);
  await db.batch([
    dropNews(db, me.id),
    forgetBirthdays(db, me.id),
    unlinkPhones(db, me.id),
    ...['visit', 'card', 'ball', 'wall', 'story'].map((about) => db.prepare('DELETE FROM notes WHERE key = ?').bind(`${about}:${me.id}`)),
    db.prepare('DELETE FROM scores WHERE member = ?').bind(me.id),
    db.prepare('DELETE FROM wins WHERE member = ?').bind(me.id),
    db.prepare('DELETE FROM parts WHERE member = ?').bind(me.id),
    // Whoever they were looking after can go home.
    db.prepare("UPDATE stays SET status = 'returned' WHERE carer = ? AND status IN ('asked', 'caring')").bind(me.id),
    db.prepare('DELETE FROM stays WHERE owner = ?').bind(me.id),
    db.prepare('DELETE FROM duels WHERE sender = ?1 OR receiver = ?1').bind(me.id),
    db.prepare('DELETE FROM cards WHERE sender = ?1 OR receiver = ?1').bind(me.id),
    dropDrawings(db),
    ...leaveWall(db, me.id),
    ...leaveContests(db, me.id),
    dropBirthdayNotes(db, me.id),
    db.prepare('DELETE FROM balls WHERE one = ?1 OR two = ?1').bind(me.id),
    db.prepare('DELETE FROM friendships WHERE one = ?1 OR two = ?1').bind(me.id),
    db.prepare('DELETE FROM friend_codes WHERE member = ?').bind(me.id),
    db.prepare('DELETE FROM presence WHERE member = ?1 OR host = ?1').bind(me.id),
    db.prepare('DELETE FROM acts WHERE sender = ?1 OR receiver = ?1').bind(me.id),
    db.prepare('DELETE FROM news WHERE member = ?').bind(me.id),
    db.prepare('DELETE FROM visits WHERE sender = ?1 OR receiver = ?1').bind(me.id),
    db.prepare('DELETE FROM members WHERE id = ?').bind(me.id),
    ...leaveStory(db, me),
    ...leaveYard(db, me.id),
    db.prepare('DELETE FROM weekends WHERE family = ?1 AND NOT EXISTS (SELECT 1 FROM members WHERE family = ?1)').bind(me.family),
    db.prepare('DELETE FROM challenges WHERE family = ?1 AND NOT EXISTS (SELECT 1 FROM members WHERE family = ?1)').bind(me.family),
    db.prepare('DELETE FROM families WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM members WHERE family = ?1)').bind(me.family),
  ]);
  return { ok: true };
}
