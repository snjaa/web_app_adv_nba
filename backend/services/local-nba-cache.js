// Node equivalent of the Worker's shared KV cache. Only public provider feeds go here.
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { dataDir } from '../config/index.js';

let database;
function open() {
  if (!database) {
    database = new DatabaseSync(join(dataDir, 'nba-cache.sqlite'));
    database.exec(
      'CREATE TABLE IF NOT EXISTS feeds (key TEXT PRIMARY KEY, body TEXT NOT NULL, expires INTEGER NOT NULL)'
    );
  }
  return database;
}

export const localNBACache = {
  async get(key) {
    const row = open()
      .prepare('SELECT body FROM feeds WHERE key = ? AND expires > ?')
      .get(key, Date.now());
    return row ? JSON.parse(row.body) : null;
  },
  async put(key, value, { expirationTtl }) {
    const db = open();
    db.prepare('DELETE FROM feeds WHERE expires <= ?').run(Date.now());
    db.prepare('INSERT OR REPLACE INTO feeds VALUES (?, ?, ?)').run(
      key,
      value,
      Date.now() + expirationTtl * 1000
    );
    db.exec(
      'DELETE FROM feeds WHERE key IN (SELECT key FROM feeds ORDER BY rowid DESC LIMIT -1 OFFSET 256)'
    );
  },
};
