import { gardenAt, huntYear, isHunt, yardDay, type YardReply } from '../src/family/protocol.ts';
import type { Database, Statement } from './worker.ts';

interface Me { id: string; family: string }

/**
 * What the family does together in its yard: the vegetable garden, watered by everyone once a day in spring, and the
 * eggs found at Easter. Null if what was sent makes no sense. Whatever comes at the wrong time of year is left out.
 */
export async function changeYard(db: Database, me: Me, { water, eggs }: Record<string, unknown>, now: number): Promise<true | null> {
  if ((water !== undefined && water !== true) || (eggs !== undefined && !isHunt(eggs))) return null;
  const { year, phase } = gardenAt(now);
  const today = yardDay(now);
  const changes: Statement[] = [];
  if (water && phase === 'grow') changes.push(db.prepare(
    `INSERT INTO watering (family, year, member, count, day) VALUES (?, ?, ?, 1, ?)
     ON CONFLICT (family, year, member) DO UPDATE SET count = count + 1, day = excluded.day WHERE excluded.day > day`,
  ).bind(me.family, year, me.id, today));
  if (isHunt(eggs) && eggs.day <= today && huntYear(eggs.day) !== null) changes.push(db.prepare(
    // The day's eggs so far, so that sending them again changes nothing.
    `INSERT INTO eggs (family, year, member, count, day, today) VALUES (?1, ?2, ?3, ?5, ?4, ?5)
     ON CONFLICT (family, year, member) DO UPDATE SET
       count = count + excluded.today - CASE WHEN excluded.day = day THEN today ELSE 0 END, day = excluded.day, today = excluded.today
     WHERE excluded.day > day OR (excluded.day = day AND excluded.today > today)`,
  ).bind(me.family, huntYear(eggs.day), me.id, eggs.day, eggs.found));
  if (changes.length) await db.batch(changes);
  return true;
}

export async function readYard(db: Database, me: Me, now: number): Promise<YardReply> {
  const { year } = gardenAt(now);
  const [water, eggs] = await Promise.all([
    db.prepare('SELECT member, count, day FROM watering WHERE family = ? AND year = ?').bind(me.family, year).all<YardReply['water'][number]>(),
    db.prepare('SELECT member, count FROM eggs WHERE family = ? AND year = ?').bind(me.family, year).all<YardReply['eggs'][number]>(),
  ]);
  return { water: water.results.map((row) => ({ ...row })), eggs: eggs.results.map((row) => ({ ...row })) };
}

export const forgetYards = (db: Database, now: number): Statement[] => ['watering', 'eggs'].map((table) =>
  db.prepare(`DELETE FROM ${table} WHERE year < ?`).bind(gardenAt(now).year));

export const leaveYard = (db: Database, member: string): Statement[] => ['watering', 'eggs'].map((table) =>
  db.prepare(`DELETE FROM ${table} WHERE member = ?`).bind(member));
