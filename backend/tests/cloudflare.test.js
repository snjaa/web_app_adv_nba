import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import worker from '../../cloudflare/worker.js';

test('Cloudflare API contracts, SQLite migrations, R2 image and shared KV cache', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const name of [
    '0001_cloudflare_schema',
    '0002_nba_snapshot',
    '0003_signup_identity',
    '0004_signup_sms',
    '0005_arena',
    '0006_arena_friends',
    '0007_profile_photos',
  ]) {
    sqlite.exec(await readFile(new URL(`../../migrations/${name}.sql`, import.meta.url), 'utf8'));
  }
  const db = {
    archiveReads: 0,
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return {
        bind: (...values) => ({
          run: () => ({ meta: { changes: stmt.run(...values).changes } }),
          first: () => stmt.get(...values) ?? null,
          raw: () => {
            if (sql.includes('FROM nba_archive')) db.archiveReads++;
            return stmt.all(...values).map(Object.values);
          },
        }),
      };
    },
    batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((stmt) => stmt.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const photo = await readFile(
    new URL('../../frontend/assets/anthony-edwards.png', import.meta.url)
  );
  const imageMetadata = {
    httpEtag: '"hero-test-etag"',
    size: photo.byteLength,
    writeHttpMetadata: (headers) => headers.set('Content-Type', 'image/png'),
  };
  const cache = new Map(),
    pictures = new Map();
  const allow = { limit: async () => ({ success: true }) };
  const env = {
    DB: db,
    NBA_CACHE: {
      get: (key) => cache.get(key) ?? null,
      put: async (key, value) => cache.set(key, value),
    },
    IMAGES: {
      put: async (key, body) => pictures.set(key, { body, httpEtag: '"avatar"' }),
      delete: async (key) => pictures.delete(key),
      get: (key, { onlyIf } = {}) =>
        pictures.get(key) ??
        (key === 'anthony-edwards.png'
          ? onlyIf.get('if-none-match') === imageMetadata.httpEtag
            ? imageMetadata
            : { ...imageMetadata, body: photo }
          : null),
      head: (key) => (key === 'anthony-edwards.png' ? imageMetadata : null),
    },
    ASSETS: { fetch: () => new Response('asset') },
    AUTH_LIMIT: allow,
    NBA_LIMIT: allow,
  };
  const origin = 'https://court.example';
  const get = (path, options) =>
    worker.fetch(new Request(origin + path, options), env, { waitUntil() {} });
  const post = (path, data, cookie) =>
    get(path, {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        ...(cookie && { Cookie: cookie }),
      },
      body: JSON.stringify(data),
    });

  assert.equal(
    (await get('/api/nba?type=availability').then((r) => r.json())).archiveSeason,
    '2025'
  );
  assert.equal((await get('/api/nba?type=hierarchy')).status, 401);
  const leaders = '/api/nba?type=leaders&season=2025&stage=REG';
  const cold = await get(leaders);
  assert.equal(cold.headers.get('X-NBA-Cache'), 'D1');
  const data = await cold.json();
  assert.ok(data.data.categories.length > 0);
  const warm = await get(leaders);
  assert.equal(warm.headers.get('X-NBA-Cache'), 'KV');
  assert.deepEqual(await warm.json(), data);
  assert.equal(db.archiveReads, 1);
  const replayDay = await get('/api/nba?type=schedule&date=2025-10-21').then((r) => r.json());
  const season = await get('/api/nba?type=season-schedule&season=2025&stage=REG');
  assert.equal(season.headers.get('X-NBA-Source'), 'archive');
  assert.equal((await season.json()).data.games[0].id, replayDay.data.games[0].id);
  const replay = await get(`/api/nba?type=pbp&game=${replayDay.data.games[0].id}`).then((r) =>
    r.json()
  );
  assert.equal(replay.data.home.alias, 'OKC');
  assert.equal(replay.data.away.alias, 'HOU');
  assert.ok(replay.data.periods.length >= 4);

  const image = await get('/assets/anthony-edwards.png');
  assert.equal(image.headers.get('Content-Type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), photo);
  assert.equal(
    (await get('/assets/anthony-edwards.png', { method: 'HEAD' })).headers.get('Content-Length'),
    String(photo.byteLength)
  );
  assert.equal(
    (
      await get('/assets/anthony-edwards.png', {
        headers: { 'If-None-Match': imageMetadata.httpEtag },
      })
    ).status,
    304
  );

  const credentials = {
    email: 'worker@example.test',
    password: 'local-test-only-123456',
    confirmPassword: 'local-test-only-123456',
    username: 'Worker1',
    phone: '+97699112233',
  };
  for (const override of [
    { confirmPassword: 'different' },
    { username: 'With spaces!' },
    { phone: 'abc' },
    ...['short1!', 'nodigits!', 'letters123', 'bad;pass1!'].map((password) => ({
      password,
      confirmPassword: password,
    })),
  ]) {
    assert.equal(
      (await post('/api/auth', { action: 'signup', ...credentials, ...override })).status,
      400
    );
  }
  env.VERIFY_MN_API_KEY = 'test';
  async function register(fields) {
    let status = 'PENDING';
    const sessionId = crypto.randomUUID();
    const sms = t.mock.method(globalThis, 'fetch', async (url, options) => {
      const sessionUrl = 'https://api.verify.mn/sessions/' + sessionId;
      if (url === sessionUrl) return Response.json({ sessionStatus: status });
      if (url === sessionUrl + '/phone') {
        assert.equal(status, 'VERIFIED');
        assert.equal(options.headers.Authorization, 'Bearer test');
        return Response.json({
          sessionId,
          phone: fields.phone.slice(4),
          verifiedAt: new Date().toISOString(),
        });
      }
      assert.equal(url, 'https://api.verify.mn/sessions');
      const payload = JSON.parse(options.body);
      assert.equal(payload.phone, fields.phone.slice(4));
      return Response.json(
        { ...payload, sessionId, shortcode: '144773', expiresAt: new Date(Date.now() + 300000) },
        { status: 201 }
      );
    });
    const send = () => post('/api/auth', { action: 'startSignupVerification', ...fields });
    const sent = await send();
    assert.equal(sent.status, 200);
    assert.equal((await sent.json()).sessionId, sessionId);
    assert.equal((await send()).status, 429);
    assert.equal(sms.mock.callCount(), 1);
    const submit = (extra) =>
      post('/api/auth', { action: 'signup', ...fields, sessionId, ...extra });
    assert.equal((await submit({ status: 'VERIFIED' })).status, 409);
    status = 'VERIFIED';
    assert.equal((await submit({ phone: '+97699112299' })).status, 400);
    const registration = await submit({});
    sms.mock.restore();
    return registration;
  }
  assert.equal((await post('/api/auth', { action: 'signup', ...credentials })).status, 400);
  const registration = await register(credentials);
  assert.equal(registration.status, 200);
  assert.match(
    registration.headers.get('Set-Cookie'),
    /HttpOnly; SameSite=Strict; Path=\/; Max-Age=86400; Secure/
  );
  const session = registration.headers.get('Set-Cookie').split(';')[0];
  const asUser = { headers: { Cookie: session } };
  assert.equal((await post('/api/auth', { action: 'signup', ...credentials })).status, 409);
  assert.deepEqual((await get('/api/account', asUser).then((r) => r.json())).user, {
    username: 'worker1',
    email: credentials.email,
    phone: credentials.phone,
  });

  assert.equal(
    (
      await post('/api/auth', {
        action: 'signup',
        ...credentials,
        email: 'another@example.test',
        phone: '+97699112244',
        username: 'worker1',
      })
    ).status,
    409
  );
  const codeRequest = { action: 'requestCode', email: credentials.email, channel: 'sms' };
  assert.equal((await post('/api/auth', codeRequest)).status, 503);
  Object.assign(env, {
    TWILIO_ACCOUNT_SID: 'test',
    TWILIO_AUTH_TOKEN: 'test',
    TWILIO_VERIFY_SERVICE_SID: 'test',
  });
  let destination;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    destination = options.body.get('To');
    const channel = destination.includes('@') ? 'email' : 'sms';
    return Response.json({
      to: destination,
      channel,
      status: options.body.get('Code') === '123456' ? 'approved' : 'pending',
    });
  });
  for (const channel of ['sms', 'email']) {
    const body = { ...codeRequest, channel };
    assert.equal((await post('/api/auth', body)).status, 200);
    assert.equal(destination, channel === 'sms' ? credentials.phone : credentials.email);
    assert.equal(
      (await post('/api/auth', { ...body, action: 'verifyCode', code: '123457' })).status,
      401
    );
    const verified = await post('/api/auth', { ...body, action: 'verifyCode', code: '123456' });
    assert.equal(verified.status, 200);
    const cookie = verified.headers.get('Set-Cookie').split(';')[0];
    assert.equal(
      (await get('/api/account', { headers: { Cookie: cookie } }).then((r) => r.json())).user.email,
      credentials.email
    );
  }
  const standings = await get('/api/nba?type=standings&season=2025&stage=REG', asUser).then((r) =>
    r.json()
  );
  const teams = standings.data.conferences.flatMap((c) => c.divisions.flatMap((d) => d.teams));
  assert.equal(teams.length, 30);
  const teamStats = await get(
    `/api/nba?type=team-stats&team=${teams[0].id}&season=2025&stage=REG`,
    asUser
  ).then((r) => r.json());
  assert.ok(teamStats.data.players.length > 0);
  const preferences = { players: [], teams: [], theme: 'team', themeTeam: 'OKC' };
  assert.equal((await post('/api/preferences', preferences, session)).status, 200);
  assert.deepEqual(await get('/api/preferences', asUser).then((r) => r.json()), preferences);
  const before = sqlite.prepare('SELECT total_changes() AS n').get().n;
  assert.equal((await post('/api/preferences', preferences, session)).status, 200);
  assert.equal(sqlite.prepare('SELECT total_changes() AS n').get().n, before);
  const combined = { ...preferences, appearance: 'dark' };
  assert.equal((await post('/api/preferences', combined, session)).status, 200);
  assert.deepEqual((await get('/api/account', asUser).then((r) => r.json())).preferences, combined);
  assert.equal(
    (await post('/api/preferences', { ...combined, appearance: 'neon' }, session)).status,
    400
  );
  const legacy = {
    id: teams[0].id,
    name: teams[0].name,
    alias: teams[0].alias || '',
    reference: '',
  };
  assert.equal(
    (await post('/api/preferences', { ...combined, teams: [legacy] }, session)).status,
    200
  );
  const following = {
    ...combined,
    revision: 0,
    teams: [{ ...legacy, pinned: true, priority: true, createdAt: Date.now() }],
  };
  assert.equal(
    (await post('/api/preferences', { ...following, owner: 'other@example.test' }, session)).status,
    401
  );
  const [one, two] = await Promise.all([
    post('/api/preferences', following, session),
    post('/api/preferences', following, session),
  ]);
  assert.deepEqual([one.status, two.status].sort(), [200, 409]);
  const after = { ...following, revision: 1 };
  assert.deepEqual((await get('/api/account', asUser).then((r) => r.json())).preferences, after);
  const conflict = await post('/api/preferences', { ...following, teams: [] }, session);
  assert.equal(conflict.status, 409);
  assert.deepEqual((await conflict.json()).preferences, after);
  assert.equal(
    (await post('/api/account', { favoriteTeam: 'OKC', proInterest: true }, session)).status,
    200
  );
  assert.equal(
    (await get('/api/account', asUser).then((r) => r.json())).profile.favoriteTeam,
    'OKC'
  );
  await t.test(
    'profile images are versioned, authenticated and independent of user preferences',
    async () => {
      const upload = (
        data,
        from = origin,
        cookie = session,
        type = 'application/x-courtside-rgb'
      ) =>
        get('/api/avatar', {
          method: 'POST',
          headers: { Origin: from, Cookie: cookie, 'Content-Type': type },
          body: data,
        });
      const pixels = Buffer.alloc(512 * 512 * 3, 140);
      assert.equal((await upload(pixels, origin, '')).status, 401);
      assert.equal((await upload(pixels, 'https://other.example')).status, 403);
      assert.equal((await upload(photo, origin, session, 'image/webp')).status, 400);
      assert.equal((await upload(Buffer.alloc(512 * 512 * 3 + 1))).status, 413);
      assert.equal((await post('/api/avatar', { preset: '../not-a-preset' }, session)).status, 400);
      assert.equal((await post('/api/avatar', { preset: 'player' }, session)).status, 200);
      const first = (await (await upload(pixels)).json()).avatar;
      assert.match(first, /^\/avatars\/[\w-]+\/[\w-]+\.png$/);
      assert.equal((await get(first)).headers.get('content-type'), 'image/png');
      assert.equal((await get('/assets' + first)).status, 404);
      assert.equal(
        sqlite.prepare('SELECT entered_arena FROM arena_profiles WHERE avatar_path=?').get(first)
          .entered_arena,
        0
      );
      assert.equal((await post('/api/avatar', { frame: false }, session)).status, 200);
      const info = async () => (await (await get('/api/account', asUser)).json()).identity;
      assert.equal((await info()).frame, false);
      assert.equal((await info()).avatar, first);
      assert.equal((await upload(Buffer.alloc(0))).status, 400);
      assert.equal((await info()).avatar, first);
      const originalPut = env.IMAGES.put;
      const log = t.mock.method(console, 'error', () => {});
      env.IMAGES.put = async () => {
        throw Error('Storage unavailable');
      };
      try {
        assert.ok(!(await upload(pixels)).ok);
        assert.equal((await info()).avatar, first);
        assert.equal(pictures.size, 1);
      } finally {
        env.IMAGES.put = originalPut;
        log.mock.restore();
      }
      const second = (await (await upload(pixels)).json()).avatar;
      assert.notEqual(first, second);
      assert.equal((await get(first)).status, 404);
      assert.equal(pictures.size, 1);
      await post('/api/avatar', { preset: 'initials' }, session);
      assert.equal((await info()).avatar, null);
      assert.equal(pictures.size, 0);
      await upload(pixels);
      assert.equal(pictures.size, 1);
      assert.equal((await get('/api/account?username=OpenName')).status, 401);
      assert.equal(
        (await get('/api/account?username=OpenName', asUser).then((r) => r.json())).available,
        true
      );
    }
  );
  const profileUpdate = { favoriteTeam: 'OKC', proInterest: true };
  assert.equal(
    (await post('/api/account', { ...profileUpdate, username: 'HoopsFan' }, session)).status,
    200
  );
  const other = {
    ...credentials,
    email: 'another@example.test',
    phone: '+97699112244',
    username: 'Member2',
  };
  assert.equal((await register(other)).status, 200);
  assert.equal(
    (await post('/api/account', { ...profileUpdate, username: 'MEMBER2' }, session)).status,
    409
  );
  for (const identifier of [credentials.email, 'HoopsFan', credentials.phone]) {
    assert.equal(
      (await post('/api/auth', { action: 'login', identifier, password: credentials.password }))
        .status,
      200
    );
  }
  assert.equal(
    (
      await post('/api/auth', {
        action: 'login',
        identifier: 'Worker1',
        password: credentials.password,
      })
    ).status,
    401
  );
  assert.equal((await get('/api/account', asUser).then((r) => r.json())).user.username, 'hoopsfan');
  assert.equal((await post('/api/auth', { action: 'logout' }, session)).status, 200);
  assert.equal((await get('/api/preferences', asUser)).status, 401);
  assert.equal((await post('/api/auth', { action: 'login', ...credentials })).status, 200);

  assert.equal((await get('/api/account?username=meMBer2', asUser)).status, 401);
  const loginAgain = async () =>
    (await post('/api/auth', { action: 'login', ...credentials })).headers
      .get('Set-Cookie')
      .split(';')[0];
  const first = await loginAgain();
  const second = await loginAgain();
  const again = { headers: { Cookie: first } };
  assert.equal(
    (await get('/api/account?username=meMBer2', again).then((r) => r.json())).available,
    false
  );
  assert.equal(
    (await get('/api/account', again).then((r) => r.json())).identity.avatar,
    '/' + [...pictures.keys()][0]
  );
  const remove = (cookie, from = origin) =>
    get('/api/account', {
      method: 'DELETE',
      headers: { Cookie: cookie, Origin: from, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: sqlite.prepare('SELECT id FROM users WHERE email = ?').get(other.email).id,
      }),
    });
  assert.equal((await remove('')).status, 401);
  assert.equal((await remove(session)).status, 401);
  assert.equal((await remove(first, 'https://other.example')).status, 403);
  env.AUTH_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await remove(first)).status, 429);
  env.AUTH_LIMIT = allow;
  const responses = await Promise.all([remove(first), remove(second)]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 401]);
  assert.equal(pictures.size, 0);
  assert.match(responses.find((r) => r.ok).headers.get('Set-Cookie'), /court_session=;.*Max-Age=0/);
  assert.equal((await get('/api/preferences', { headers: { Cookie: second } })).status, 401);
  assert.deepEqual(
    sqlite
      .prepare('SELECT email FROM users')
      .all()
      .map((r) => r.email),
    [other.email]
  );
  assert.equal(
    sqlite
      .prepare('SELECT count(*) n FROM sessions WHERE user_id NOT IN (SELECT id FROM users)')
      .get().n,
    0
  );
});
