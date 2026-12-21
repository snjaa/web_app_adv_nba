import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const base = process.env.TEST_URL || 'http://localhost:3099';
async function call(path, { data, cookie, origin = base } = {}) {
  const r = await fetch(base + path, {
    method: data ? 'POST' : 'GET',
    headers: {
      ...(data ? { 'Content-Type': 'application/json', Origin: origin } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  return {
    status: r.status,
    body: await r.json(),
    cookie: r.headers.get('set-cookie')?.split(';')[0],
  };
}
test('local accounts, persistence API and isolation', async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'court-test-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  const child = spawn(
    process.execPath,
    [
      '--import',
      new URL('./mock-signup-sms.js', import.meta.url).href,
      fileURLToPath(new URL('../server.js', import.meta.url)),
    ],
    {
      env: {
        ...process.env,
        PORT: new URL(base).port,
        DATA_DIR: dataDir,
        MONGODB_URI: '',
        NODE_ENV: 'test',
        PUBLIC_ORIGIN: base,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  t.after(() => child.kill());
  await new Promise((resolve, reject) => {
    child.stdout.once('data', resolve);
    child.once('error', reject);
    child.once('exit', (code) => code && reject(Error('Server startup failed')));
  });
  assert.equal((await call('/api/preferences')).status, 401);
  const email = 'test-' + Date.now() + '@example.test',
    password = 'a-test-password-123';
  async function register(fields) {
    const sent = await call('/api/auth', {
      data: { action: 'startSignupVerification', ...fields },
    });
    assert.equal(sent.status, 200);
    return call('/api/auth', {
      data: { action: 'signup', ...fields, sessionId: sent.body.sessionId },
    });
  }
  const signup = await register({
    username: 'Local1',
    phone: '+97699112234',
    confirmPassword: password,
    email,
    password,
  });
  assert.equal(signup.status, 200);
  const cookie = signup.cookie;
  assert.ok(cookie);
  assert.deepEqual((await call('/api/account', { cookie })).body.user, {
    username: 'local1',
    email,
    phone: '+97699112234',
  });
  const pref = {
    players: [
      {
        id: '12345678-1234-1234-1234-123456789abc',
        name: 'Test Player',
        reference: '123',
        alias: '',
      },
    ],
    teams: [],
    theme: 'dark',
    themeTeam: 'BOS',
  };
  assert.equal((await call('/api/preferences', { cookie, data: pref })).status, 200);
  assert.deepEqual((await call('/api/preferences', { cookie })).body, pref);
  assert.equal(
    (await call('/api/preferences', { cookie, data: { ...pref, theme: 'invalid' } })).status,
    400
  );
  assert.equal(
    (await call('/api/preferences', { cookie, data: pref, origin: 'https://wrong.test' })).status,
    403
  );
  assert.equal((await call('/api/account')).body.user, null);
  assert.equal(
    (await call('/api/auth', { data: { action: 'login', email, password: 'wrong-password' } }))
      .status,
    401
  );
  const login = await call('/api/auth', { data: { action: 'login', email, password } });
  assert.equal(login.status, 200);
  assert.deepEqual((await call('/api/preferences', { cookie: login.cookie })).body, pref);
  const themed = { ...pref, theme: 'team', appearance: 'system' };
  assert.equal(
    (await call('/api/preferences', { cookie: login.cookie, data: themed })).status,
    200
  );
  assert.deepEqual((await call('/api/account', { cookie: login.cookie })).body.preferences, themed);
  const second = await register({
    username: 'Local2',
    phone: '+97699112235',
    confirmPassword: password,
    email: 'other-' + email,
    password,
  });
  assert.deepEqual((await call('/api/preferences', { cookie: second.cookie })).body.players, []);
  const profile = { favoriteTeam: 'BOS', proInterest: false };
  assert.equal(
    (await call('/api/account', { cookie, data: { ...profile, username: 'LOCAL2' } })).status,
    409
  );
  assert.equal(
    (await call('/api/account', { cookie, data: { ...profile, username: 'Bad;Name' } })).status,
    400
  );
  assert.equal(
    (await call('/api/account', { cookie, data: { ...profile, username: 'NewFan' } })).status,
    200
  );
  for (const identifier of [email, 'NEWFAN', '+976 9911 2234']) {
    assert.equal(
      (await call('/api/auth', { data: { action: 'login', identifier, password } })).status,
      200
    );
  }
  assert.equal(
    (await call('/api/auth', { data: { action: 'login', identifier: 'Local1', password } })).status,
    401
  );
  assert.equal((await call('/api/account', { cookie })).body.user.username, 'newfan');
  assert.equal((await call('/api/auth', { cookie, data: { action: 'logout' } })).status, 200);
  assert.equal((await call('/api/preferences', { cookie })).status, 401);
  assert.equal((await call('/api/nba?type=bad')).status, 400);
  assert.equal(
    (await call('/api/nba?type=profile&player=12345678-1234-1234-1234-123456789abc')).status,
    401
  );
  assert.equal(
    (await call('/api/preferences', { cookie: login.cookie, data: { ...pref, players: [null] } }))
      .status,
    400
  );
  assert.equal(
    (await call('/api/nba?type=team-stats&season=2025&team=12345678-1234-1234-1234-123456789abc'))
      .status,
    401
  );

  // Only issue destructive requests to the isolated child process.
  if (process.env.TEST_URL) return;
  const read = async (name) => JSON.parse(await readFile(join(dataDir, name + '.json'), 'utf8'));
  const otherId = (await read('users')).find((u) => u.email !== email).id;
  const remove = (token, origin = base) =>
    fetch(base + '/api/account', {
      method: 'DELETE',
      headers: { Cookie: token, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: otherId }),
    });
  assert.equal((await remove('')).status, 401);
  assert.equal((await remove(cookie)).status, 401);
  assert.equal((await remove(login.cookie, 'https://wrong.example')).status, 403);
  const responses = await Promise.all([remove(login.cookie), remove(login.cookie)]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 401]);
  assert.match(responses.find((r) => r.ok).headers.get('set-cookie'), /court_session=;.*Max-Age=0/);
  assert.equal((await call('/api/preferences', { cookie: login.cookie })).status, 401);
  assert.equal(
    (await call('/api/account', { cookie: second.cookie })).body.user.email,
    'other-' + email
  );
  assert.deepEqual(
    (await read('users')).map((u) => u.id),
    [otherId]
  );
  assert.ok((await read('sessions')).every(([, s]) => s.id === otherId));
});
