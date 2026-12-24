import { NEWS_DAYS, type NewsItem, type PetCard, type ScoreReport } from '../src/family/protocol.ts';
import type { Database, Statement } from './worker.ts';

const DAY = 86_400_000;
const MOST = 40;
interface Me { id: string; family: string }

const add = (db: Database, me: Me, key: string, kind: NewsItem['kind'], detail: string, now: number) =>
  db.prepare('INSERT OR REPLACE INTO news (family, key, member, kind, detail, at) VALUES (?, ?, ?, ?, ?, ?)').bind(me.family, key, me.id, kind, detail, now);

export const newsOfJoining = (db: Database, me: Me, now: number): Statement => add(db, me, `joined:${me.id}`, 'joined', '', now);

/** What the family would like to hear of: a pet hatched or grown up. */
export function newsOfPet(db: Database, me: Me, before: PetCard, after: PetCard, now: number): Statement[] {
  // It's named a moment after it hatches.
  if (!before.name && after.name && after.stage !== 'egg') {
    const named = db.prepare("UPDATE news SET detail = ? WHERE family = ? AND key = ? AND detail = ''").bind(after.name, me.family, `born:${me.id}`);
    if (before.stage === after.stage) return [named];
  }
  if (before.stage === after.stage || after.stage === 'egg' || after.stage === 'dead') return [];
  if (before.stage === 'egg' || after.stage === 'baby') return [add(db, me, `born:${me.id}`, 'born', after.name, now)];
  return after.stage === 'adult' ? [add(db, me, `adult:${me.id}`, 'adult', after.name, now)] : [];
}

/** Better than anyone in the family has ever done. Run before the scores are saved. The first score in a game isn't news. */
export const newsOfScores = (db: Database, me: Me, scores: ScoreReport[], now: number): Statement[] =>
  scores.filter(({ at }) => at !== null && at > now - 3 * DAY).sort((a, b) => a.score - b.score).map(({ board, score }) => db.prepare(
    `INSERT OR REPLACE INTO news (family, key, member, kind, detail, at) SELECT ?1, ?2, ?3, 'record', ?4, ?5
     WHERE ?6 > (SELECT MAX(score) FROM scores WHERE board = ?7 AND member IN (SELECT id FROM members WHERE family = ?1))`,
  ).bind(me.family, `record:${board}`, me.id, `${board}:${score}`, now, score, board));

/** The family's last two weeks, the newest first. Visits by friends from outside aren't the family's business. */
export async function familyNews(db: Database, me: Me, now: number): Promise<{ news: NewsItem[] }> {
  const since = now - NEWS_DAYS * DAY;
  await db.batch([db.prepare('DELETE FROM news WHERE family = ? AND at < ?').bind(me.family, since)]);
  const ours = '(SELECT id FROM members WHERE family = ?1)';
  // D1 takes at most five of these SELECTs in one.
  const { results } = await db.prepare(
    `SELECT kind, member AS who, NULL AS "to", detail AS what, at FROM news WHERE family = ?1 AND member IN ${ours}
     UNION ALL SELECT CASE kind WHEN 'play' THEN 'visit' WHEN 'party' THEN 'visit' ELSE 'gift' END, sender, receiver, kind, at FROM visits WHERE receiver IN ${ours} AND sender IN ${ours} AND at > ?2
     UNION ALL SELECT CASE text WHEN 'd:' THEN 'drawing' ELSE 'present' END, sender, receiver, CASE text WHEN 'd:' THEN '' ELSE SUBSTR(text, 1, 3) END, at FROM cards WHERE receiver IN ${ours} AND sender IN ${ours} AND at > ?2 AND (text = 'd:' OR text LIKE 'p:%')
     UNION ALL SELECT 'challenge', NULL, NULL, '', done FROM challenges WHERE family = ?1 AND done > ?2
     UNION ALL SELECT 'weekend', NULL, NULL, '', done FROM weekends WHERE family = ?1 AND done > ?2
     ORDER BY at DESC LIMIT ${MOST}`,
  ).bind(me.family, since).all<NewsItem>();
  return { news: results.map((item) => ({ ...item })) };
}
