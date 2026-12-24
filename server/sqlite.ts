import { readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import type { Database, Statement } from './worker.ts';

/** Stands in for Cloudflare's database in tests and on your own computer. Lives in memory only. */
export function memoryDatabase(): Database {
  // Asked for this way because bundlers don't know this module yet.
  const { DatabaseSync: Sqlite } = process.getBuiltinModule('node:sqlite') as { DatabaseSync: typeof DatabaseSync };
  const db = new Sqlite(':memory:');
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

  class Local implements Statement {
    readonly sql: string;
    values: (string | number | null)[] = [];
    constructor(sql: string) {
      // As strict as Cloudflare's.
      if (sql.split('UNION').length > 5) throw new Error('too many terms in compound SELECT');
      this.sql = sql;
    }
    bind(...values: (string | number | null)[]) {
      const bound = new Local(this.sql);
      bound.values = values;
      return bound;
    }
    async first<T>() {
      return (db.prepare(this.sql).get(...this.values) as T | undefined) ?? null;
    }
    async all<T>() {
      return { results: db.prepare(this.sql).all(...this.values) as T[] };
    }
    run() {
      db.prepare(this.sql).run(...this.values);
    }
  }
  return {
    prepare: (sql) => new Local(sql),
    async batch(statements) {
      db.exec('BEGIN');
      try {
        for (const statement of statements as Local[]) statement.run();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
