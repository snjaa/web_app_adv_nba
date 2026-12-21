import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('season reads share a provider request and survive a cold memory cache', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'court-nba-cache-'));
  const previousDir = process.env.DATA_DIR;
  process.env.DATA_DIR = dir;
  t.after(async () => {
    if (previousDir === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = previousDir;
    await rm(dir, { recursive: true, force: true });
  });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ categories: [] }));
  const { localNBACache } = await import('../services/local-nba-cache.js');
  const request = new Request('https://court.example/api/nba?type=leaders&season=2025&stage=REG');
  const options = { SPORTRADAR_API_KEY: 'test', NBA_CACHE: localNBACache };
  for (const instance of ['first', 'cold']) {
    const { nbaAPI } = await import('../services/nba.service.js?instance=' + instance);
    const response = await nbaAPI(request, options, { waitUntil() {} });
    assert.deepEqual((await response.json()).data, { categories: [] });
    assert.equal(response.headers.get('X-NBA-Cache'), instance === 'first' ? 'provider' : 'KV');
  }
  assert.equal(fetch.mock.callCount(), 1);
  const { nbaRoutes } = await import('../routes/nba.routes.js');
  const previousKey = process.env.SPORTRADAR_API_KEY;
  process.env.SPORTRADAR_API_KEY = 'test';
  t.after(() => {
    if (previousKey === undefined) delete process.env.SPORTRADAR_API_KEY;
    else process.env.SPORTRADAR_API_KEY = previousKey;
  });
  const dispatch = () =>
    nbaRoutes({
      url: new URL('https://court.example/api/nba?type=standings&season=2025&stage=REG'),
      req: { method: 'GET', socket: { remoteAddress: 'test' } },
      user: { id: 'test' },
      res: {
        writeHead(status) {
          assert.equal(status, 200);
        },
        end(body) {
          assert.deepEqual(JSON.parse(body).data, { categories: [] });
        },
      },
    });
  await Promise.all([dispatch(), dispatch()]);
  assert.equal(fetch.mock.callCount(), 2);
});

test('Replay reads the v8 games schedule and caches it separately from daily feeds', async (t) => {
  const { nbaAPI } = await import('../services/nba.service.js?replay');
  const writes = [];
  const env = {
    SPORTRADAR_API_KEY: 'test',
    NBA_CACHE: {
      get: async () => null,
      put: async (key, value, options) => writes.push([key, options.expirationTtl]),
    },
  };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ games: [] }));
  const read = (query) =>
    nbaAPI(new Request('https://court.example/api/nba?' + query), env, { waitUntil() {} });
  for (const stage of ['REG', 'PST', 'PRE']) {
    const query = 'type=season-schedule&season=2025&stage=' + stage;
    assert.equal((await read(query)).status, 200);
    const path = 'games/2025/' + stage + '/schedule.json';
    assert.equal(
      fetch.mock.calls.at(-1).arguments[0],
      'https://api.sportradar.com/nba/trial/v8/en/' + path
    );
    assert.deepEqual(writes.at(-1), ['provider:v1:' + path, 3600]);
    assert.equal((await read(query)).headers.get('X-NBA-Cache'), 'memory');
  }
  assert.equal((await read('type=schedule&date=2025-10-21')).status, 200);
  assert.equal(writes.length, 3);
  assert.equal(fetch.mock.callCount(), 4);
});
