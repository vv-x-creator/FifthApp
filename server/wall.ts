import { isWallPost, KEEP_WALL_DAYS, type WallPost, type WallReply } from '../src/family/protocol.ts';
import type { Database, Statement } from './worker.ts';

const DAY = 86_400_000;
const POSTS_PER_DAY = 40;
const MOST = 50;
interface Me { id: string; family: string }

/**
 * The family's own wall. Takes in a new post, a heart or the removal of one's own post, and returns the latest.
 * Everything is tied to the member's family, so friends from outside never see it. Null if the post makes no sense.
 */
export async function changeWall(db: Database, me: Me, { post, heart, remove }: Record<string, unknown>, now: number): Promise<{ posted: boolean } | 'too-many' | null> {
  if (post !== undefined) {
    if (!isWallPost(post)) return null;
    const today = await db.prepare('SELECT COUNT(*) AS n FROM wall WHERE member = ? AND at > ? AND id <> ?').bind(me.id, now - DAY, post.id).first<{ n: number }>();
    if (today!.n >= POSTS_PER_DAY) return 'too-many';
    await db.batch([
      // Sent again after a bad connection, it changes nothing.
      db.prepare('INSERT OR IGNORE INTO wall (id, family, member, kind, body, at) VALUES (?, ?, ?, ?, ?, ?)').bind(post.id, me.family, me.id, post.kind, post.body, now),
    ]);
    return { posted: true };
  }
  if (typeof heart === 'object' && heart !== null) {
    const { id, on } = heart as { id?: unknown; on?: unknown };
    if (typeof id !== 'string') return null;
    await db.batch([on === true
      ? db.prepare('INSERT OR IGNORE INTO hearts (post, member) SELECT id, ?1 FROM wall WHERE id = ?2 AND family = ?3 AND member <> ?1').bind(me.id, id, me.family)
      : db.prepare('DELETE FROM hearts WHERE post = ? AND member = ?').bind(id, me.id)]);
  }
  if (typeof remove === 'string') await db.batch([
    db.prepare('DELETE FROM hearts WHERE post IN (SELECT id FROM wall WHERE id = ? AND member = ?)').bind(remove, me.id),
    db.prepare('DELETE FROM wall WHERE id = ? AND member = ?').bind(remove, me.id),
  ]);
  return { posted: false };
}

/** The newest first. */
export async function readWall(db: Database, me: Me, now: number): Promise<WallReply> {
  const { results } = await db.prepare(
    `SELECT id, member AS "from", kind, body, at, (SELECT GROUP_CONCAT(hearts.member) FROM hearts WHERE hearts.post = wall.id) AS hearts
     FROM wall WHERE family = ? AND at > ? ORDER BY at DESC, id LIMIT ${MOST}`,
  ).bind(me.family, now - KEEP_WALL_DAYS * DAY).all<Omit<WallPost, 'hearts'> & { hearts: string | null }>();
  return { posts: results.map((post) => ({ ...post, hearts: post.hearts ? post.hearts.split(',') : [] })) };
}

/** Once an hour, whether or not anyone plays: old posts, and drawings that have been received. */
export const forgetWall = (db: Database, now: number): Statement[] => [
  db.prepare('DELETE FROM hearts WHERE post IN (SELECT id FROM wall WHERE at < ?)').bind(now - KEEP_WALL_DAYS * DAY),
  db.prepare('DELETE FROM wall WHERE at < ?').bind(now - KEEP_WALL_DAYS * DAY),
  dropDrawings(db),
];
export const dropDrawings = (db: Database): Statement => db.prepare('DELETE FROM drawings WHERE id NOT IN (SELECT id FROM cards WHERE taken = 0)');

export const leaveWall = (db: Database, member: string): Statement[] => [
  db.prepare('DELETE FROM hearts WHERE member = ?1 OR post IN (SELECT id FROM wall WHERE member = ?1)').bind(member),
  db.prepare('DELETE FROM wall WHERE member = ?').bind(member),
];
