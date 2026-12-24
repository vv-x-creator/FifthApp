import { MESSAGES } from '../src/i18n.ts';
import type { DuelReport, StayReport, VisitKind } from '../src/family/protocol.ts';
import { afterNight, isPushAddress, isReminder, MAX_PLAN, type PushAddress, type ReminderKind } from '../src/notify/protocol.ts';
import { forgetBackups } from './backup.ts';
import { forgetWall } from './wall.ts';
import { forgetYards } from './yard.ts';
import { forgetContests } from './contest.ts';
import { authorization, encrypt, newServerKeys, type ServerKeys } from './push.ts';
import type { Database, Env, Statement } from './worker.ts';

const HOUR = 3_600_000;
/** Cloudflare's free plan allows little work per run. The rest waits a minute. */
const PER_RUN = 10;
const MAX_TRIES = 4;
const MAX_PHONES = 2000;
/** Longer than a pet can live unattended. */
const FORGET_AFTER = 45 * 24 * HOUR;
/** Push services want to know who to turn to about problems. */
const CONTACT = 'https://vv-x-creator.github.io/Tamagotcha/';

interface Phone { id: string; endpoint: string; p256dh: string; auth: string; language: 'fi' | 'en'; name: string }
/** News that names someone: a visitor, a relative who asks or answers, a rival, or a pet in care. */
type NamedKind = VisitKind | 'guest' | 'ask' | 'accept' | 'decline' | 'return' | 'duel' | 'duelled' | 'card' | 'treasure' | 'present' | 'drawing' | 'wall' | 'story' | 'tale' | 'birthday' | 'water' | 'egg' | 'throw';
/** Messages where `who` is the number of the text. */
type TextKind = 'drunk' | 'hungover';
const isText = (kind: string): kind is TextKind => kind === 'drunk' || kind === 'hungover';
interface Me { id: string; family: string }
interface Note { phone: string; key: string; kind: ReminderKind | NamedKind | TextKind | 'hello' | 'challenge' | 'weekend'; who: string; due: number; tries: number }

/** Made on first use and kept in the database, so there's no key for anyone to set up. */
async function serverKeys(db: Database): Promise<ServerKeys> {
  const read = () => db.prepare("SELECT value FROM settings WHERE key = 'push-keys'").first<{ value: string }>();
  let row = await read();
  if (!row) {
    // If two requests get here at once, the first one's keys stay.
    await db.batch([db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('push-keys', ?)").bind(JSON.stringify(await newServerKeys()))]);
    row = await read();
  }
  return JSON.parse(row!.value) as ServerKeys;
}
export const publicKey = async (db: Database) => ({ key: (await serverKeys(db)).publicKey });

const addNote = (db: Database, { phone, key, kind, who, due, tries }: Note) => db.prepare(
  'INSERT OR REPLACE INTO notes (phone, key, kind, who, due, tries) VALUES (?, ?, ?, ?, ?, ?)',
).bind(phone, key, kind, who, due, tries);

/** Takes in a phone's address and plan. Returns null if the request makes no sense. */
export async function savePhone(
  env: Env, body: Record<string, unknown>, id: string, member: string | null, limit: () => Promise<void>, now: number,
): Promise<{ ok: true; delivered?: boolean } | null> {
  const { DB: db } = env;
  const { push, language, name, offset, plan, hello } = body;
  if (!isPushAddress(push) || (language !== 'fi' && language !== 'en') || typeof name !== 'string' || name.length > 10) return null;
  if (typeof offset !== 'number' || !Number.isInteger(offset) || Math.abs(offset) > 16 * 60 || !Array.isArray(plan)) return null;

  const known = await db.prepare('SELECT id FROM phones WHERE id = ?').bind(id).first();
  if (!known || hello === true) await limit();
  if (!known && (await db.prepare('SELECT COUNT(*) AS n FROM phones').first<{ n: number }>())!.n >= MAX_PHONES) return null;

  const coming = plan.slice(0, MAX_PLAN).filter(isReminder).filter(({ at }) => at > now && at < now + FORGET_AFTER);
  await db.batch([
    db.prepare(
      'INSERT OR REPLACE INTO phones (id, endpoint, p256dh, auth, language, name, "offset", member, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(id, push.endpoint, push.p256dh, push.auth, language, name, offset, member, now),
    db.prepare("DELETE FROM notes WHERE phone = ? AND key LIKE 'plan:%'").bind(id),
    ...coming.map((r) => addNote(db, { phone: id, key: `plan:${r.kind}:${r.at}`, kind: r.kind, who: 'who' in r ? r.who : 'which' in r ? String(r.which) : '', due: r.at, tries: 0 })),
  ]);
  if (hello !== true) return { ok: true };
  const status = await push1(env, await serverKeys(db), { id, ...push, language, name }, 'hello', '', now);
  return { ok: true, delivered: status >= 200 && status < 300 };
}

export function forgetPhone(db: Database, id: string): Statement[] {
  return [db.prepare('DELETE FROM notes WHERE phone = ?').bind(id), db.prepare('DELETE FROM phones WHERE id = ?').bind(id)];
}

/** Leaves alone what's already planned. */
export const addNoteOnce = (db: Database, { phone, key, kind, who, due }: { phone: string; key: string; kind: NamedKind; who: string; due: number }) =>
  db.prepare('INSERT OR IGNORE INTO notes (phone, key, kind, who, due, tries) VALUES (?, ?, ?, ?, ?, 0)').bind(phone, key, kind, who, due);

/** The player is in the game, so they'll see their visitors and prizes there. */
export const dropNews = (db: Database, member: string) =>
  db.prepare("DELETE FROM notes WHERE (key LIKE 'visit:%' OR key LIKE 'challenge:%' OR key LIKE 'weekend:%' OR key LIKE 'stay:%' OR key LIKE 'duel:%' OR key LIKE 'card:%' OR key LIKE 'ball:%' OR key LIKE 'wall:%' OR key LIKE 'story:%') AND phone IN (SELECT id FROM phones WHERE member = ?)").bind(member);
export const unlinkPhones = (db: Database, member: string) => db.prepare('UPDATE phones SET member = NULL WHERE member = ?').bind(member);

/** Plans a note about each new visit. One visitor makes one note, about the gift if there was one. */
export async function tellAboutVisits(db: Database, sender: string, now: number): Promise<void> {
  const { results } = await db.prepare(
    `SELECT phones.id AS phone, phones."offset" AS "offset", visits.kind AS kind, members.nick AS who
     FROM visits JOIN phones ON phones.member = visits.receiver JOIN members ON members.id = visits.sender
     WHERE visits.sender = ? AND visits.at = ? ORDER BY visits.kind = 'play' DESC`,
  ).bind(sender, now).all<{ phone: string; offset: number; kind: VisitKind; who: string }>();
  if (!results.length) return;
  await db.batch(results.map(({ phone, offset, kind, who }) => {
    // The visitor may still be choosing a gift.
    const note = { phone, key: `visit:${sender}`, kind, who, due: afterNight(now + 60_000, offset), tries: 0 };
    if (kind !== 'play') return addNote(db, note);
    return db.prepare('INSERT OR IGNORE INTO notes (phone, key, kind, who, due, tries) VALUES (?, ?, ?, ?, ?, 0)').bind(phone, note.key, kind, who, note.due);
  }));
}

/** Tells the relative who is asked, or the owner about the answer. */
export async function tellAboutStays(db: Database, me: string, reports: StayReport[], now: number): Promise<void> {
  const expected = { ask: 'asked', accept: 'caring', decline: 'declined', return: 'returned' } as const;
  for (const { id, kind } of reports) {
    // An earlier message about this stay is out of date either way.
    if (kind === 'end') await db.batch([db.prepare('DELETE FROM notes WHERE key = ?').bind(`stay:${id}`)]);
    if (!(kind in expected)) continue;
    const news = kind as keyof typeof expected;
    const { results } = await db.prepare(
      `SELECT phones.id AS phone, phones."offset" AS "offset", members.nick AS who
       FROM stays JOIN phones ON phones.member = ${news === 'ask' ? 'stays.carer' : 'stays.owner'} JOIN members ON members.id = ?1
       WHERE stays.id = ?2 AND stays.status = ?3 AND stays.at = ?4 AND ${news === 'ask' ? 'stays.owner' : 'stays.carer'} = ?1`,
    ).bind(me, id, expected[news], now).all<{ phone: string; offset: number; who: string }>();
    if (results.length) await db.batch(results.map(({ phone, offset, who }) => addNote(db, { phone, key: `stay:${id}`, kind: news, who, due: afterNight(now, offset), tries: 0 })));
  }
}

/** Tells the relative who is dared, or the one who dared how it went. */
export async function tellAboutDuels(db: Database, me: string, reports: DuelReport[], now: number): Promise<void> {
  for (const { id, kind } of reports) {
    if (kind === 'seen') continue;
    const asked = kind === 'ask';
    const { results } = await db.prepare(
      `SELECT phones.id AS phone, phones."offset" AS "offset", members.nick AS who
       FROM duels JOIN phones ON phones.member = ${asked ? 'duels.receiver' : 'duels.sender'} JOIN members ON members.id = ?1
       WHERE duels.id = ?2 AND ${asked ? 'duels.at = ?3 AND duels.sender' : 'duels.answered = ?3 AND duels.receiver'} = ?1`,
    ).bind(me, id, now).all<{ phone: string; offset: number; who: string }>();
    if (results.length) await db.batch(results.map(({ phone, offset, who }) => addNote(db, { phone, key: `duel:${id}`, kind: asked ? 'duel' : 'duelled', who, due: afterNight(now, offset), tries: 0 })));
  }
}

/** One note per sender, however many greetings. */
export async function tellAboutCards(db: Database, sender: string, now: number): Promise<void> {
  const { results } = await db.prepare(
    `SELECT phones.id AS phone, phones."offset" AS "offset", members.nick AS who, MIN(cards.text) AS text, COUNT(*) AS many
     FROM cards JOIN phones ON phones.member = cards.receiver JOIN members ON members.id = cards.sender WHERE cards.sender = ? AND cards.at = ?
     GROUP BY phones.id`,
  ).bind(sender, now).all<{ phone: string; offset: number; who: string; text: string; many: number }>();
  if (results.length) await db.batch(results.map(({ phone, offset, who, text, many }) => addNote(db, { phone, key: `card:${sender}`, kind: (many === 1 && ({ gift: 'treasure', p: 'present', d: 'drawing', water: 'water', egg: 'egg' } as const)[text.split(':')[0]!]) || 'card', who, due: afterNight(now, offset), tries: 0 })));
}

export const dropStoryNotes = (db: Database, member: string) =>
  db.prepare("DELETE FROM notes WHERE key LIKE 'story:%' AND phone IN (SELECT id FROM phones WHERE member = ?)").bind(member);

/** Whoever is looking at the wall needn't be told of it. */
export const dropWallNotes = (db: Database, member: string) =>
  db.prepare("DELETE FROM notes WHERE key LIKE 'wall:%' AND phone IN (SELECT id FROM phones WHERE member = ?)").bind(member);

/** Tells the rest of the family that there's something new, but not what. Several in a row make one note. */
export const tellAboutWall = (db: Database, me: Me, now: number) => tellFamily(db, me, 'wall', `wall:${me.id}`, now);
/** The same for a new page in the story, or its last one. */
export const tellAboutStory = (db: Database, me: Me, finished: boolean, now: number) => tellFamily(db, me, finished ? 'tale' : 'story', `story:${me.id}`, now);

async function tellFamily(db: Database, me: Me, kind: NamedKind, key: string, now: number): Promise<void> {
  const { results } = await db.prepare(
    `SELECT phones.id AS phone, phones."offset" AS "offset", (SELECT nick FROM members WHERE id = ?1) AS who
     FROM phones JOIN members ON members.id = phones.member WHERE members.family = ?2 AND members.id <> ?1`,
  ).bind(me.id, me.family).all<{ phone: string; offset: number; who: string }>();
  if (results.length) await db.batch(results.map(({ phone, offset, who }) =>
    addNoteOnce(db, { phone, key, kind, who, due: afterNight(now + 2 * 60_000, offset) })));
}

/** Tells whoever the ball is on its way to. Not at once: they may both be playing just now. */
export async function tellAboutBalls(db: Database, me: string, now: number): Promise<void> {
  const { results } = await db.prepare(
    `SELECT phones.id AS phone, phones."offset" AS "offset", members.nick AS who
     FROM balls JOIN phones ON phones.member = balls.turn JOIN members ON members.id = ?1 WHERE ?1 IN (one, two) AND turn <> ?1 AND at = ?2`,
  ).bind(me, now).all<{ phone: string; offset: number; who: string }>();
  if (results.length) await db.batch(results.map(({ phone, offset, who }) => addNote(db, { phone, key: `ball:${me}`, kind: 'throw', who, due: afterNight(now + 60_000, offset), tries: 0 })));
}

/** Plans a note for everyone else if this member just completed the family's challenge, or its weekend work. */
export async function tellAboutChallenge(db: Database, me: { id: string; family: string }, now: number, kind: 'challenge' | 'weekend'): Promise<void> {
  const { results } = await db.prepare(
    `SELECT phones.id AS phone, phones."offset" AS "offset", won.week AS week
     FROM ${kind}s AS won JOIN members ON members.family = won.family JOIN phones ON phones.member = members.id
     WHERE won.family = ? AND won.done = ? AND members.id <> ?`,
  ).bind(me.family, now, me.id).all<{ phone: string; offset: number; week: number }>();
  if (!results.length) return;
  await db.batch(results.map(({ phone, offset, week }) =>
    addNote(db, { phone, key: `${kind}:${week}`, kind, who: '', due: afterNight(now, offset), tries: 0 })));
}

/** Sends one notification and returns the push service's answer, or 0 if it couldn't be reached. */
async function push1(env: Env, keys: ServerKeys, phone: PushAddress & Omit<Phone, 'id'> & { id?: string }, kind: Note['kind'], who: string, now: number): Promise<number> {
  const words = MESSAGES[phone.language].push;
  const body = isText(kind) ? words[kind][Number(who) % words[kind].length] : who ? words.named[kind as NamedKind](who) : words[kind as ReminderKind | 'hello' | 'challenge' | 'weekend'];
  try {
    const reply = await (env.send ?? fetch)(phone.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await authorization(phone.endpoint, keys, CONTACT, now),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(12 * 3600),
        Urgency: 'high',
      },
      body: await encrypt(JSON.stringify({ title: phone.name || 'Tamagotcha', body, tag: isText(kind) ? 'text' : who ? `${kind === 'guest' || kind === 'wall' || kind === 'birthday' ? kind : kind === 'story' || kind === 'tale' ? 'story' : 'visit'}-${who}` : kind === 'challenge' || kind === 'weekend' ? kind : 'pet' }), phone),
    });
    if (!reply.ok) console.warn('push refused', reply.status, (await reply.text()).slice(0, 200));
    return reply.status;
  } catch (error) {
    console.warn('push failed', error);
    return 0;
  }
}

/** Runs every minute: sends what's due. */
export async function deliver(env: Env, now = Date.now()): Promise<void> {
  const { DB: db } = env;
  // Taken out before sending, so that nothing is ever sent twice.
  const { results: due } = await db.prepare(
    `DELETE FROM notes WHERE (phone, key) IN (SELECT phone, key FROM notes WHERE due <= ? ORDER BY due LIMIT ?)
     RETURNING phone, key, kind, who, due, tries`,
  ).bind(now, PER_RUN).all<Note>();
  if (!due.length) {
    // A quiet minute, once an hour: forget phones that haven't been heard of for long.
    if (Math.floor(now / 60_000) % 60 === 0) {
      await db.batch([
        db.prepare('DELETE FROM notes WHERE phone IN (SELECT id FROM phones WHERE seen < ?)').bind(now - FORGET_AFTER),
        db.prepare('DELETE FROM phones WHERE seen < ?').bind(now - FORGET_AFTER),
        forgetBackups(db, now),
        ...forgetWall(db, now),
        ...forgetContests(db, now),
        ...forgetYards(db, now),
      ]);
    }
    return;
  }
  const keys = await serverKeys(db);
  const after = await Promise.all(due.map(async (note): Promise<Statement[]> => {
    const phone = await db.prepare('SELECT * FROM phones WHERE id = ?').bind(note.phone).first<Phone>();
    if (!phone) return [];
    const status = await push1(env, keys, phone, note.kind, note.who, now);
    // The player removed the game or turned notifications off in the phone's settings.
    if (status === 404 || status === 410) return forgetPhone(db, phone.id);
    const tryAgain = (status === 0 || status === 429 || status >= 500) && note.tries + 1 < MAX_TRIES;
    return tryAgain ? [addNote(db, { ...note, due: now + 5 * 60_000 * 2 ** note.tries, tries: note.tries + 1 })] : [];
  }));
  if (after.flat().length) await db.batch(after.flat());
}
