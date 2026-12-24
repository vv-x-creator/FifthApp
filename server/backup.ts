import { isBackup, isBackupId } from '../src/family/protocol.ts';
import type { Database, Statement } from './worker.ts';

const MAX_BACKUPS = 3000;
/** A pet doesn't come back after this long, and nobody is waiting for it. */
const KEEP = 400 * 86_400_000;

/** What the phone sends is as good as a password, so only its hash is stored. */
async function hash(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Keeps a copy that only the player's code opens. Moved means that another phone has taken the pet over. */
export async function saveBackup(
  db: Database, body: Record<string, unknown>, limit: () => Promise<void>, now: number,
): Promise<{ ok: true } | { moved: true } | null> {
  if (!isBackup(body)) return null;
  const { phone, data, claim } = body;
  const id = await hash(body.id);
  const known = await db.prepare('SELECT phone FROM backups WHERE id = ?').bind(id).first<{ phone: string }>();
  if (known && known.phone !== phone && !claim) return { moved: true };
  if (!known) {
    await limit();
    if ((await db.prepare('SELECT COUNT(*) AS n FROM backups').first<{ n: number }>())!.n >= MAX_BACKUPS) return null;
  }
  await db.batch([db.prepare('INSERT OR REPLACE INTO backups (id, phone, data, at) VALUES (?, ?, ?, ?)').bind(id, phone, data, now)]);
  return { ok: true };
}

/** Wrong codes are counted, so nobody can sit and try them. */
export async function readBackup(db: Database, { id }: Record<string, unknown>, limit: () => Promise<void>): Promise<{ data: string | null; at: number } | null> {
  if (!isBackupId(id)) return null;
  const found = await db.prepare('SELECT data, at FROM backups WHERE id = ?').bind(await hash(id)).first<{ data: string; at: number }>();
  if (found) return { ...found };
  await limit();
  return { data: null, at: 0 };
}

export async function dropBackup(db: Database, { id, phone }: Record<string, unknown>): Promise<{ ok: true } | null> {
  if (!isBackupId(id) || typeof phone !== 'string') return null;
  await db.batch([db.prepare('DELETE FROM backups WHERE id = ? AND phone = ?').bind(await hash(id), phone)]);
  return { ok: true };
}

export const forgetBackups = (db: Database, now: number): Statement => db.prepare('DELETE FROM backups WHERE at < ?').bind(now - KEEP);
