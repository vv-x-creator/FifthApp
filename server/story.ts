import { isStoryPart, KEEP_STORIES, STORY_PAGES, STORY_TURN_MS, type StoryPage, type StoryReply } from '../src/family/protocol.ts';
import type { Database, Statement } from './worker.ts';

interface Me { id: string; family: string }

/** The number of the story being written, ?1 being the family. Finished ones have a row of their own. */
const NOW = '(SELECT COALESCE(MAX(n), 0) + 1 FROM stories WHERE family = ?1)';

/**
 * The family's story, a page from each in turn. Takes in a new page or the removal of one's own. A page comes too late
 * if the story has been finished in the meantime, or if the latest one is by the same member and less than a day old.
 * Null if the page makes no sense.
 */
export async function changeStory(db: Database, me: Me, { page, remove }: Record<string, unknown>, now: number): Promise<'added' | 'finished' | 'late' | 'nothing' | null> {
  if (page === undefined) {
    if (typeof remove === 'string') await db.batch([db.prepare('DELETE FROM pages WHERE id = ? AND member = ?').bind(remove, me.id)]);
    return 'nothing';
  }
  if (!isStoryPart(page)) return null;
  const { id, story, text, art } = page;
  await db.batch([
    // Sent again after a bad connection, it changes nothing.
    db.prepare(
      `INSERT OR IGNORE INTO pages (id, family, story, page, member, text, art, at)
       SELECT ?3, ?1, ?4, (SELECT COALESCE(MAX(page), 0) + 1 FROM pages WHERE family = ?1 AND story = ?4), ?2, ?5, ?6, ?7
       WHERE ?4 = ${NOW} AND NOT EXISTS (
         SELECT 1 FROM pages WHERE family = ?1 AND story = ?4 AND member = ?2 AND at > ?8
         AND page = (SELECT MAX(page) FROM pages WHERE family = ?1 AND story = ?4))`,
    ).bind(me.family, me.id, id, story, text, art, now, now - STORY_TURN_MS),
    db.prepare(
      `INSERT OR IGNORE INTO stories (family, n, at) SELECT ?1, ?2, ?3
       WHERE ?2 = ${NOW} AND (SELECT COUNT(*) FROM pages WHERE family = ?1 AND story = ?2) >= ${STORY_PAGES}`,
    ).bind(me.family, story, now),
    db.prepare(`DELETE FROM pages WHERE family = ?1 AND story < ${NOW} - ${KEEP_STORIES}`).bind(me.family),
  ]);
  const mine = await db.prepare('SELECT EXISTS (SELECT 1 FROM stories WHERE family = pages.family AND n = pages.story) AS done FROM pages WHERE id = ? AND member = ?')
    .bind(id, me.id).first<{ done: number }>();
  return !mine ? 'late' : mine.done ? 'finished' : 'added';
}

/** The one being written and the latest finished ones, page by page. */
export async function readStory(db: Database, me: Me): Promise<StoryReply> {
  const [now, pages] = await Promise.all([
    db.prepare(`SELECT ${NOW} AS n`).bind(me.family).first<{ n: number }>(),
    db.prepare('SELECT id, story, member AS "from", text, art, at FROM pages WHERE family = ? ORDER BY story, page').bind(me.family).all<StoryPage>(),
  ]);
  return { now: now!.n, pages: pages.results.map((page) => ({ ...page })) };
}

/** After the member is gone: their pages, and the family's stories with its last member. */
export const leaveStory = (db: Database, me: Me): Statement[] => [
  db.prepare('DELETE FROM pages WHERE member = ?').bind(me.id),
  db.prepare('DELETE FROM stories WHERE family = ?1 AND NOT EXISTS (SELECT 1 FROM members WHERE family = ?1)').bind(me.family),
];
