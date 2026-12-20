import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { signupSMS } from '../services/signup-sms.js';

test('Verify sessions are bound to the signup, expire and can only be used once', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'court-verify-'));
  process.env.DATA_DIR = dir;
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { signupDatabase } = await import('../services/local-signup.js');
  const db = signupDatabase();
  let now = Date.now(),
    status = 'PENDING',
    conflict = true;
  t.mock.method(Date, 'now', () => now);
  const sessions = new Map();
  let wrongPhone = true;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://api.verify.mn/sessions') {
      assert.equal(options.headers.Authorization, 'Bearer test');
      const payload = JSON.parse(options.body);
      assert.match(payload.text, /^[0-9A-F]{8}$/);
      if (conflict) {
        conflict = false;
        return new Response(null, { status: 409 });
      }
      const sessionId = crypto.randomUUID();
      sessions.set(url + '/' + sessionId, { sessionId, phone: payload.phone });
      return Response.json(
        { ...payload, sessionId, shortcode: '144773', expiresAt: new Date(now + 300000) },
        { status: 201 }
      );
    }
    if (url.endsWith('/phone')) {
      const session = sessions.get(url.slice(0, -'/phone'.length));
      assert.ok(session);
      assert.equal(status, 'VERIFIED');
      assert.equal(options.headers.Authorization, 'Bearer test');
      return Response.json({
        sessionId: session.sessionId,
        phone: wrongPhone ? '99112299' : session.phone,
        verifiedAt: new Date(now).toISOString(),
      });
    }
    assert.ok(sessions.has(url));
    return Response.json({ status });
  });
  const request = (fields) =>
    signupSMS(
      {
        action: 'startSignupVerification',
        email: 'sms@example.test',
        username: 'Test',
        phone: '+97699112233',
        password: 'test-password-1',
        ...fields,
      },
      'test',
      db,
      async () => false
    );
  assert.equal((await request({ phone: '+14155552671' })).status, 400);
  const start = async () => ({ sessionId: (await request()).session.sessionId, action: 'signup' });
  const first = await start();
  assert.equal((await request({ ...first, status: 'VERIFIED' })).status, 409);
  now += 60000;
  const second = await start();
  status = 'VERIFIED';
  assert.equal((await request(first)).status, 400);
  now += 300000;
  assert.equal((await request(second)).status, 400);
  const last = await start();
  assert.equal((await request({ ...last, email: 'else@example.test' })).status, 400);
  assert.equal((await request(last)).status, 400);
  wrongPhone = false;
  const outcomes = await Promise.all([request(last), request(last)]);
  assert.equal(outcomes.filter((r) => r === null).length, 1);
  assert.equal(outcomes.filter((r) => r?.status === 400).length, 1);
});
