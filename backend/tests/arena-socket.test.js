import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { defaults } from '../../frontend/pages/arena/model.js';

// Two independent signed-in clients through the actual HTTP upgrade handler.
test(
  'Arena WebSockets require a session and same origin, then resume a shared room',
  { timeout: 20000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'arena-test-'));
    const url = 'http://127.0.0.1:31987';
    const file = (path) => fileURLToPath(new URL(path, import.meta.url));
    const processHandle = spawn(
      process.execPath,
      ['--import', file('./mock-signup-sms.js'), file('../server.js')],
      {
        env: {
          ...process.env,
          SPORTRADAR_API_KEY: '',
          HOST: '127.0.0.1',
          DATA_DIR: dir,
          PORT: '31987',
          PUBLIC_ORIGIN: url,
        },
        stdio: ['ignore', 'pipe', 'inherit'],
      }
    );
    const peers = [];
    t.after(async () => {
      for (const ws of peers) ws.terminate();
      if (processHandle.exitCode == null) {
        const done = once(processHandle, 'exit');
        processHandle.kill();
        await done;
      }
      await rm(dir, { recursive: true, force: true });
    });
    await Promise.race([
      once(processHandle.stdout, 'data'),
      once(processHandle, 'exit').then(() => {
        throw Error('Local test server failed');
      }),
    ]);
    async function register(n) {
      const password = 'local-reference1!';
      const auth = (action, sessionId) =>
        fetch(url + '/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: url },
          body: JSON.stringify({
            action,
            sessionId,
            username: 'Arena' + n,
            phone: '+9769911223' + n,
            email: 'arena' + n + '@example.test',
            password,
            confirmPassword: password,
          }),
        });
      const { sessionId } = await (await auth('startSignupVerification')).json();
      const response = await auth('signup', sessionId);
      assert.equal(response.status, 200);
      return response.headers.get('set-cookie').split(';')[0];
    }
    const open = (cookie, room = '', origin = url) => {
      const ws = new WebSocket(url.replace('http:', 'ws:') + '/api/arena?room=' + room, {
        headers: { Cookie: cookie, Origin: origin },
      });
      peers.push(ws);
      const packets = [];
      ws.on('message', (bytes) => packets.push(JSON.parse(bytes)));
      async function wait(predicate) {
        for (let i = 0; i < 240; i++) {
          const item = packets.find(predicate);
          if (item) return item;
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw Error('Timed out waiting for a room message');
      }
      return { ws, wait, send: (m) => ws.send(JSON.stringify(m)) };
    };
    const a = await register(1),
      b = await register(2);
    await assert.rejects(once(open('').ws, 'open'));
    await assert.rejects(once(open(a, '', 'https://example.test').ws, 'open'));
    const x = open(a),
      y = open(b);
    const home = await x.wait((m) => m.me);
    assert.equal(home.me.username, 'arena1');
    assert.doesNotMatch(JSON.stringify(home), /password|@example|9911223|court_session/);
    await y.wait((m) => m.me);
    for (const p of [x, y])
      p.send({ seq: 1, action: 'queue', settings: { format: defaults.format } });
    const id = (await x.wait((m) => m.room)).room;
    assert.equal((await y.wait((m) => m.room)).room, id);
    const u = open(a, id),
      v = open(b, id);
    const state = (m) => m.type === 'state';
    const sa = await u.wait(state),
      sb = await v.wait(state);
    assert.notEqual(sa.side, sb.side);
    u.send({ seq: 1, action: 'ready' });
    await v.wait((m) => m.room?.teams[sa.side].ready);
    u.ws.close();
    await once(u.ws, 'close');
    const resumed = await open(a, id).wait(state);
    assert.equal(resumed.side, sa.side);
    assert.equal(resumed.room.teams[sa.side].ready, true);
    assert.equal(resumed.room.id, id);
  }
);
