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

/** A phone is left in peace after this many a day, by its own clock. Only a pet in danger may still call. */
const A_DAY = 3;
/** And for this long after each. */
const PEACE = 2 * HOUR;
/** These can't wait for a quiet moment, though they count as well. */
const SOON = new Set<Note['kind']>(['ask', 'accept', 'decline', 'return']);
/** What relatives and friends have been up to. It's told in one message in the evening, to those who haven't been in the game since. */
const NEWS = ['play', 'cake', 'flower', 'ball', 'party', 'duel', 'duelled', 'card', 'treasure', 'present', 'drawing', 'wall', 'story', 'tale', 'water', 'egg', 'throw', 'challenge', 'weekend'] as const satisfies Note['kind'][];
const isNews = (kind: string) => (NEWS as readonly string[]).includes(kind);
const NEWS_HOUR = 18;
const localDay = (at: number, offset: number) => Math.floor((at - offset * 60_000) / (24 * HOUR));
const localTime = (day: number, hour: number, offset: number) => (day * 24 + hour) * HOUR + offset * 60_000;
/** The next evening, in the phone's own time. */
export function newsTime(now: number, offset: number): number {
  const today = localTime(localDay(now, offset), NEWS_HOUR, offset);
  return today > now ? today : today + 24 * HOUR;
}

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
  const status = await push1(env, await serverKeys(db), { ...push, name }, { body: MESSAGES[language].push.hello, tag: 'pet' }, now);
  return { ok: true, delivered: status >= 200 && status < 300 };
}

export function forgetPhone(db: Database, id: string): Statement[] {
  return [db.prepare('DELETE FROM notes WHERE phone = ?').bind(id), db.prepare('DELETE FROM pushes WHERE phone = ?').bind(id), db.prepare('DELETE FROM phones WHERE id = ?').bind(id)];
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
    const note = { phone, key: `visit:${sender}`, kind, who, due: newsTime(now, offset), tries: 0 };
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
    if (results.length) await db.batch(results.map(({ phone, offset, who }) => addNote(db, { phone, key: `duel:${id}`, kind: asked ? 'duel' : 'duelled', who, due: newsTime(now, offset), tries: 0 })));
  }
}

/** One note per sender, however many greetings. */
export async function tellAboutCards(db: Database, sender: string, now: number): Promise<void> {
  const { results } = await db.prepare(
    `SELECT phones.id AS phone, phones."offset" AS "offset", members.nick AS who, MIN(cards.text) AS text, COUNT(*) AS many
     FROM cards JOIN phones ON phones.member = cards.receiver JOIN members ON members.id = cards.sender WHERE cards.sender = ? AND cards.at = ?
     GROUP BY phones.id`,
  ).bind(sender, now).all<{ phone: string; offset: number; who: string; text: string; many: number }>();
  if (results.length) await db.batch(results.map(({ phone, offset, who, text, many }) => addNote(db, { phone, key: `card:${sender}`, kind: (many === 1 && ({ gift: 'treasure', p: 'present', d: 'drawing', water: 'water', egg: 'egg' } as const)[text.split(':')[0]!]) || 'card', who, due: newsTime(now, offset), tries: 0 })));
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
    addNoteOnce(db, { phone, key, kind, who, due: newsTime(now, offset) })));
}

/** Tells whoever the ball is on its way to. */
export async function tellAboutBalls(db: Database, me: string, now: number): Promise<void> {
  const { results } = await db.prepare(
    `SELECT phones.id AS phone, phones."offset" AS "offset", members.nick AS who
     FROM balls JOIN phones ON phones.member = balls.turn JOIN members ON members.id = ?1 WHERE ?1 IN (one, two) AND turn <> ?1 AND at = ?2`,
  ).bind(me, now).all<{ phone: string; offset: number; who: string }>();
  if (results.length) await db.batch(results.map(({ phone, offset, who }) => addNote(db, { phone, key: `ball:${me}`, kind: 'throw', who, due: newsTime(now, offset), tries: 0 })));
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
    addNote(db, { phone, key: `${kind}:${week}`, kind, who: '', due: newsTime(now, offset), tries: 0 })));
}

interface Message { body: string; tag: string }
/** What the phone shows. Several pieces of news make one message, which names whoever they're about. */
function messageOf(language: Phone['language'], notes: Note[]): Message {
  const words = MESSAGES[language].push;
  const { kind, who } = notes[0]!;
  if (notes.length > 1) return { body: words.news([...new Set(notes.map((note) => note.who).filter(Boolean))]), tag: 'news' };
  if (isText(kind)) return { body: words[kind][Number(who) % words[kind].length]!, tag: 'text' };
  const body = who ? words.named[kind as NamedKind](who) : words[kind as ReminderKind | 'challenge' | 'weekend'];
  return { body, tag: isNews(kind) ? 'news' : who ? `${kind === 'guest' || kind === 'birthday' ? kind : 'visit'}-${who}` : 'pet' };
}

/** Sends one notification and returns the push service's answer, or 0 if it couldn't be reached. */
async function push1(env: Env, keys: ServerKeys, phone: PushAddress & { name: string }, message: Message, now: number): Promise<number> {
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
      body: await encrypt(JSON.stringify({ title: phone.name || 'Tamagotcha', ...message }), phone),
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
        db.prepare('DELETE FROM pushes WHERE last < ?').bind(now - 2 * 24 * HOUR),
        forgetBackups(db, now),
        ...forgetWall(db, now),
        ...forgetContests(db, now),
        ...forgetYards(db, now),
      ]);
    }
    return;
  }
  const keys = await serverKeys(db);
  const phones = new Map<string, Note[]>();
  for (const note of due) phones.set(note.phone, [...phones.get(note.phone) ?? [], note]);
  const after = await Promise.all([...phones].map(([id, notes]) => deliverTo(env, keys, id, notes, now)));
  if (after.flat().length) await db.batch(after.flat());
}

/** The more a note matters, the sooner it gets one of the day's few places. */
const rank = ({ kind }: Note) => (kind === 'danger' ? 0 : SOON.has(kind) ? 1 : isNews(kind) ? 3 : isText(kind) ? 4 : 2);

/** Sends what one phone may be bothered with now, and puts off the rest. Returns what to write down of it. */
async function deliverTo(env: Env, keys: ServerKeys, id: string, notes: Note[], now: number): Promise<Statement[]> {
  const { DB: db } = env;
  const phone = await db.prepare('SELECT phones.*, pushes.day AS day, pushes.count AS count, pushes.last AS last FROM phones LEFT JOIN pushes ON pushes.phone = phones.id WHERE phones.id = ?')
    .bind(id).first<Phone & { offset: number; day: number | null; count: number | null; last: number | null }>();
  if (!phone) return [];
  const today = localDay(now, phone.offset);
  let sent = phone.day === today ? phone.count ?? 0 : 0;
  let last = phone.last ?? 0;
  const news = notes.filter(({ kind }) => isNews(kind));
  if (news.length) {
    // The rest of the news, if it didn't fit in this minute's share.
    const { results } = await db.prepare(`DELETE FROM notes WHERE phone = ? AND due <= ? AND kind IN (${NEWS.map((kind) => `'${kind}'`).join(', ')}) RETURNING phone, key, kind, who, due, tries`)
      .bind(id, now).all<Note>();
    news.push(...results);
  }
  const messages = [...notes.filter(({ kind }) => !isNews(kind)).map((note) => [note]), ...(news.length ? [news] : [])].sort(([a], [b]) => rank(a!) - rank(b!));
  const changes: Statement[] = [];
  const later = (group: Note[], due: number, tries = 0) => changes.push(...group.map((note) => addNote(db, { ...note, due, tries: note.tries + tries })));
  let counted = false;
  for (const group of messages) {
    const { kind, tries } = group[0]!;
    if (kind !== 'danger') {
      const resting = now - last < PEACE && !SOON.has(kind);
      // Talk is only for a day when nothing else has been said, and isn't worth saving.
      if (isText(kind) && (sent > 0 || resting)) continue;
      if (sent >= A_DAY) { later(group, isNews(kind) ? localTime(today + 1, NEWS_HOUR, phone.offset) : afterNight(localTime(today + 1, 0, phone.offset), phone.offset)); continue; }
      if (resting) { later(group, afterNight(last + PEACE, phone.offset)); continue; }
    }
    const status = await push1(env, keys, phone, messageOf(phone.language, group), now);
    // The player removed the game or turned notifications off in the phone's settings.
    if (status === 404 || status === 410) return forgetPhone(db, id);
    if (status >= 200 && status < 300) { sent++; last = now; counted = true; }
    else if ((status === 0 || status === 429 || status >= 500) && tries + 1 < MAX_TRIES) later(group, now + 5 * 60_000 * 2 ** tries, 1);
  }
  if (counted) changes.push(db.prepare('INSERT OR REPLACE INTO pushes (phone, day, count, last) VALUES (?, ?, ?, ?)').bind(id, today, sent, last));
  return changes;
}
