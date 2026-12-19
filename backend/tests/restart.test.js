import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedRoute } from '../../frontend/js/core/account.js';
import { getConfig } from '../config/index.js';
import { nbaPath } from '../services/nba.service.js';
const base = 'http://localhost:3103';
test('route guard and API validation', () => {
  assert.equal(allowedRoute('players', { user: null }), 'login');
  assert.equal(allowedRoute('replays', { user: null }), 'replays');
  assert.equal(allowedRoute('players', { user: { id: 'test' } }), 'players');
  assert.equal(nbaPath(new URL(base + '/api/nba?type=schedule&date=2026-02-30')), null);
  assert.equal(
    nbaPath(new URL(base + '/api/nba?type=schedule&date=2026-02-28')),
    'games/2026/02/28/schedule.json'
  );
});
test('session survives server restart and logout revokes it', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'court-restart-'));
  let child;
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill();
      await exit;
    }
  }
  t.after(async () => {
    await stop();
    await rm(dir, { recursive: true, force: true });
  });
  async function start() {
    child = spawn(
      process.execPath,
      [
        '--import',
        new URL('./mock-signup-sms.js', import.meta.url).href,
        fileURLToPath(new URL('../server.js', import.meta.url)),
      ],
      {
        env: {
          ...process.env,
          PORT: '3103',
          HOST: '127.0.0.1',
          DATA_DIR: dir,
          MONGODB_URI: '',
          NODE_ENV: 'test',
          PUBLIC_ORIGIN: base,
          SPORTRADAR_API_KEY: '',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );
    await Promise.race([
      once(child.stdout, 'data'),
      once(child, 'exit').then(() => {
        throw Error('Server exited');
      }),
    ]);
  }
  const call = (path, data, cookie) =>
    fetch(base + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        ...(data ? { 'Content-Type': 'application/json', Origin: base } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
  await start();
  const fields = {
    username: 'Restart1',
    phone: '+97699112236',
    confirmPassword: 'test-password-123',
    email: 'restart@example.test',
    password: 'test-password-123',
  };
  const sent = await call('/api/auth', { action: 'startSignupVerification', ...fields });
  const { sessionId } = await sent.json();
  const r = await call('/api/auth', { action: 'signup', ...fields, sessionId });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  assert.match(r.headers.get('set-cookie'), /HttpOnly/);
  assert.equal((await call('/api/nba?type=schedule&date=2026-02-28')).status, 503);
  await stop();
  await start();
  assert.equal(
    (await (await call('/api/account', null, cookie)).json()).user.email,
    'restart@example.test'
  );
  assert.equal((await call('/api/auth', { action: 'logout' }, cookie)).status, 200);
  await stop();
  await start();
  assert.equal((await (await call('/api/account', null, cookie)).json()).user, null);
});

test('statistics aggregation and matchup rating', async () => {
  const { combine, rating } = await import('../../frontend/pages/data-explorer/statistics.js');
  const result = combine([
    { total: { games_played: 2, points: 20, field_goals_made: 5, field_goals_att: 10 } },
    { total: { games_played: 3, points: 40, field_goals_made: 10, field_goals_att: 20 } },
  ]);
  assert.equal(result.average.points, 12);
  assert.equal(result.total.field_goals_pct, 0.5);
  assert.equal(rating({ average: { points: 12, rebounds: 5 } }), 18);
  assert.equal(rating({}), null);
});
