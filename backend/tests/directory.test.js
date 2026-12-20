import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sortCareer } from '../../frontend/pages/data-explorer/directory-model.js';
import { gameDays } from '../../frontend/pages/live-replay/game-picker.js';

import worker from '../../cloudflare/worker.js';
import { nbaAPI } from '../services/nba.service.js';
import { nbaRoutes } from '../routes/nba.routes.js';

const url = 'https://court.example/api/nba?type=players&season=2026&stage=REG';
test('Player pages require authentication on both servers and reject invalid parameters', async () => {
  assert.equal((await worker.fetch(new Request(url), {}, {})).status, 401);
  let statusCode;
  await nbaRoutes({
    url: new URL(url),
    req: { method: 'GET' },
    res: {
      writeHead(n) {
        statusCode = n;
      },
      setHeader() {},
      end() {},
    },
  });
  assert.equal(statusCode, 401);
  for (const param of [
    'page=0',
    'page=1.2',
    'page=-1',
    'position=invalid',
    'query=' + 'a'.repeat(101),
  ])
    assert.equal((await nbaAPI(new Request(url + '&' + param), {}, {})).status, 400);
});

test('Players API stops early, limits rows, deduplicates trades and filters before paging', async (t) => {
  const clubs = Array.from({ length: 30 }, (_, i) => ({
    id: 'team' + i,
    alias: 'T' + i,
    market: 'City ' + String(i).padStart(2, '0'),
    name: 'Club',
  }));
  const players = Array.from({ length: 545 }, (_, i) => ({
    id: String(i),
    full_name: i === 544 ? 'Luka Dončić' : 'Player ' + i,
    position: i % 2 ? 'C' : 'G-F',
    average: { points: i, minutes: 40 },
    total: { games_played: 5 },
  }));
  const stats = new Map(
    clubs.map(({ id }, i) => [id, { id, players: players.slice(i * 19, i * 19 + 19) }])
  );
  stats.get('team2').players.unshift(players[0]);
  const keys = new Map(),
    visited = [];
  const env = {
    SPORTRADAR_API_KEY: 'test',
    NBA_CACHE: {
      async get(key) {
        if (key.endsWith('hierarchy.json'))
          return { data: { conferences: [{ divisions: [{ teams: clubs }] }] } };
        if (key.endsWith('statistics.json')) {
          const team = key.split('/').at(-2);
          visited.push(team);
          return { data: stats.get(team) };
        }
        return keys.get(key) ?? null;
      },
      async put(key, body) {
        keys.set(key, JSON.parse(body));
      },
    },
  };
  t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Unexpected provider request');
  });
  async function load(params) {
    const r = await nbaAPI(new Request(url + '&' + params), env, { waitUntil() {} });
    assert.equal(r.status, 200);
    const { data } = await r.json();
    assert.ok(data.players.length <= 20);
    return data;
  }
  const first = await load('page=1&clubs=1&limit=999');
  assert.equal(first.clubs.length, 30);
  assert.equal(first.players.length, 20);
  assert.equal(first.players[0].average.minutes, undefined);
  assert.deepEqual(visited, ['team0', 'team1']);
  const second = await load('page=2');
  assert.deepEqual(visited, ['team0', 'team1', 'team2']);
  assert.deepEqual((await load('page=1')).players, first.players);
  assert.equal(visited.length, 3);
  assert.equal(second.clubs, undefined);
  const found = await load('team=team28&query=doncic&position=G');
  assert.equal(visited.at(-1), 'team28');
  assert.equal(found.players[0].id, '544');
  assert.equal(found.hasNext, false);
  const all = [];
  for (let page = 1; page <= 28; page++) {
    const result = await load('page=' + page);
    assert.equal(result.hasNext, page < 28);
    assert.equal(result.players.length, page === 28 ? 5 : 20);
    all.push(...result.players.map((p) => p.id));
  }
  assert.equal(new Set(all).size, 545);
  assert.equal((await load('query=zzz')).players.length, 0);
  assert.equal(
    (await load('position=C')).players.every((p) => p.position === 'C'),
    true
  );
  assert.equal(fetch.mock.callCount(), 0);
});

test('Season stats sort numerically in both directions with missing data last', () => {
  const rows = [2, null, 10, 0].map((n, i) => ({
    year: 2020 + i,
    stat: { total: { games_played: n }, average: { points: n } },
  }));
  for (const field of ['games_played', 'points']) {
    assert.deepEqual(
      sortCareer(rows, field).map((r) => r.year),
      [2022, 2020, 2023, 2021]
    );
    assert.deepEqual(
      sortCareer(rows, field, false).map((r) => r.year),
      [2023, 2020, 2022, 2021]
    );
  }
  assert.equal(rows[0].year, 2020);
});

test('Replay groups only finished games by Eastern date and either home or away team', () => {
  const games = ['closed', 'complete', 'scheduled', 'postponed', 'cancelled', 'inprogress'].map(
    (status, i) => ({
      id: String(i),
      status,
      home: { alias: i === 0 ? 'LAL' : 'BOS' },
      away: { alias: i === 1 ? 'DAL' : 'NYK' },
      scheduled: i === 0 ? '2026-11-01T02:00:00Z' : '2026-11-03T00:30:00Z',
    })
  );
  assert.deepEqual([...gameDays(games).keys()], ['2026-11-02', '2026-10-31']);
  assert.deepEqual([...gameDays(games, 'DAL').keys()], ['2026-11-02']);
  assert.equal(gameDays(games, 'BOS').get('2026-11-02').length, 1);
  assert.equal(gameDays(games, 'BOS', true).get('2026-11-02').length, 2);
  assert.equal(gameDays(games, 'SEA').size, 0);
});

test('Draft classes include both rounds, unique pick numbers and known drafting teams', async () => {
  const file = new URL('../../frontend/pages/data-explorer/draft-classes.json', import.meta.url);
  const { years, clubs } = JSON.parse(await readFile(file, 'utf8'));
  for (let y = 1989; y <= 2026; y++) {
    const rows = years[y];
    assert.ok(rows.length >= 54 && rows.length <= 60);
    assert.deepEqual([...new Set(rows.map((r) => r[0]))], [1, 2]);
    let last = 0;
    for (const [, pick, name, pos, team] of rows) {
      assert.ok(pick > last && name && pos && clubs[team]);
      last = pick;
    }
  }
  assert.equal(years[2025][0][2], 'Cooper Flagg');
  assert.equal(years[2018][2][4], 'ATL');
});
