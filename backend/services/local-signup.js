import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from '../config/index.js';

let database;
export function signupDatabase() {
  if (!database) {
    database = new DatabaseSync(join(dataDir, 'signup.sqlite'));
    database.exec(
      readFileSync(new URL('../../migrations/0004_signup_sms.sql', import.meta.url), 'utf8')
    );
  }
  return {
    prepare(sql) {
      const statement = database.prepare(sql);
      return {
        bind: (...args) => ({
          first: () => statement.get(...args),
          run: () => ({ meta: statement.run(...args) }),
        }),
      };
    },
  };
}
