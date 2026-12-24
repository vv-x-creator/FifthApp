import { isBirthday, isWeek, nextBirthday, weekOf } from '../src/family/protocol.ts';
import { addNoteOnce } from './notify.ts';
import type { Database, Statement } from './worker.ts';

const DAY = 86_400_000;
const KEEP_WEEKS = 5;
interface Me { id: string; family: string }

/** The drawing takes part in this week's contest. A new one takes the place of the member's earlier one. */
export const enterContest = (db: Database, me: Me, post: string, week: unknown, now: number): Statement[] => (isWeek(week) && week === weekOf(now) ? [
  db.prepare(`INSERT OR REPLACE INTO contest (family, week, member, post) SELECT ?1, ?2, ?3, id FROM wall WHERE id = ?4 AND member = ?3 AND kind = 'art'`).bind(me.family, week, me.id, post),
] : []);

/** Frames last week's best drawing, once. Whatever happens on the wall after that changes nothing, unless its maker removes it. */
export const judgeContest = (db: Database, family: string, now: number): Statement => db.prepare(
  `INSERT OR IGNORE INTO frames (family, week, post, member, art)
   SELECT contest.family, contest.week, wall.id, wall.member, wall.body FROM contest JOIN wall ON wall.id = contest.post
   WHERE contest.family = ?1 AND contest.week = ?2 AND EXISTS (SELECT 1 FROM hearts WHERE post = wall.id)
   ORDER BY (SELECT COUNT(*) FROM hearts WHERE post = wall.id) DESC, wall.at LIMIT 1`,
).bind(family, weekOf(now) - 1);

export const frameOf = (db: Database, family: string, now: number) => db.prepare(
  'SELECT week, member, art FROM frames WHERE family = ? AND week = ?',
).bind(family, weekOf(now) - 1).first<{ week: number; member: string; art: string }>();

export const withdraw = (db: Database, me: Me, post: string): Statement[] => ['contest', 'frames'].map((table) =>
  db.prepare(`DELETE FROM ${table} WHERE post = ? AND member = ?`).bind(post, me.id));

export const forgetContests = (db: Database, now: number): Statement[] => ['contest', 'frames'].map((table) =>
  db.prepare(`DELETE FROM ${table} WHERE week < ?`).bind(weekOf(now) - KEEP_WEEKS));

export const leaveContests = (db: Database, member: string): Statement[] => ['contest', 'frames', 'birthdays'].map((table) =>
  db.prepare(`DELETE FROM ${table} WHERE member = ?`).bind(member));

// --- Birthdays ---------------------------------------------------------------

export const dropBirthdayNotes = (db: Database, member: string): Statement => db.prepare("DELETE FROM notes WHERE key LIKE 'bday:' || ? || ':%'").bind(member);

/** Whoever leaves needn't be reminded of the others. */
export const forgetBirthdays = (db: Database, member: string): Statement => db.prepare("DELETE FROM notes WHERE key LIKE 'bday:%' AND phone IN (SELECT id FROM phones WHERE member = ?)").bind(member);

/** Only a day and a month, and only if the player has told them. Undefined comes from games that don't know of birthdays. */
export function saveBirthday(db: Database, member: string, before: string | null, birthday: unknown): Statement[] {
  if (birthday === undefined || birthday === before) return [];
  if (birthday === null) return [db.prepare('DELETE FROM birthdays WHERE member = ?').bind(member), dropBirthdayNotes(db, member)];
  if (!isBirthday(birthday)) return [];
  return [db.prepare('INSERT OR REPLACE INTO birthdays (member, day) VALUES (?, ?)').bind(member, birthday), dropBirthdayNotes(db, member)];
}

const AHEAD = 60 * DAY;
/** Reminders of the relatives' birthdays for the member's own phones, on the morning of the day. Planned again and again, but written once. */
export async function planBirthdays(db: Database, me: Me, now: number): Promise<void> {
  const { results } = await db.prepare(
    `SELECT phones.id AS phone, phones."offset" AS "offset", members.id AS id, nick, birthdays.day AS day
     FROM phones JOIN members ON members.family = ?2 AND members.id <> ?1 JOIN birthdays ON birthdays.member = members.id WHERE phones.member = ?1`,
  ).bind(me.id, me.family).all<{ phone: string; offset: number; id: string; nick: string; day: string }>();
  const notes = results.flatMap(({ phone, offset, id, nick, day }) => {
    const local = now - offset * 60_000;
    const date = nextBirthday(day, local);
    const due = date + 9 * 3_600_000 + offset * 60_000;
    return due > now && due < now + AHEAD ? [addNoteOnce(db, { phone, key: `bday:${id}:${new Date(date).getUTCFullYear()}`, kind: 'birthday', who: nick, due })] : [];
  });
  if (notes.length) await db.batch(notes);
}
