import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pageOf, sortCareer } from '../../frontend/pages/data-explorer/directory-model.js';
import { gameDays } from '../../frontend/pages/live-replay/game-picker.js';

test('Player pages contain 20 distinct players and apply filters before pagination', () => {
  const players = Array.from({ length: 545 }, (_, i) => ({
    id: String(i),
    full_name: i === 544 ? 'Luka Dončić' : 'Player ' + i,
    position: i % 2 ? 'C' : 'G-F',
    records: new Map([[i === 544 ? 'DAL' : 'DET', {}]]),
    average: { points: i },
  }));
  const filters = { team: 'all', query: '', position: 'all' };
  const first = pageOf(players, filters, 1);
  assert.equal(first.pages, 28);
  assert.equal(first.rows.length, 20);
  const items = Array.from({ length: 28 }, (_, i) => pageOf(players, filters, i + 1).rows).flat();
  assert.equal(new Set(items).size, 545);
  assert.equal(pageOf(players, filters, 29).rows.length, 5);
  const found = pageOf(players, { team: 'DAL', query: 'Doncic', position: 'G' }, 8);
  assert.equal(found.current, 1);
  assert.deepEqual(found.rows, [players.at(-1)]);
  assert.equal(pageOf(players, { ...filters, query: 'zzz' }, 1).rows.length, 0);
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
