import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validPreferences,
  defaultPreferences,
  nextPreferences,
} from '../validators/preferences.js';
import { preferences } from '../../frontend/js/core/theme.js';
import { preferenceWriter } from '../../frontend/js/core/preference-writer.js';
import {
  schedule,
  watchlist,
  moveFollow,
  restoreFollow,
  orderedFollows,
  normalize,
  projections,
  roundedPeriods,
  personalized,
} from '../../frontend/pages/home/following-model.js';

const saved = { id: '12345678-1234-1234-1234-123456789abc', name: 'A', reference: '11', alias: '' };
test('Legacy favorites stay intact, new records validate IDs, limits, flags and time', () => {
  const legacy = { ...defaultPreferences(), players: [saved] };
  assert.deepEqual(preferences(legacy), legacy);
  const upgraded = {
    ...legacy,
    revision: 0,
    players: [
      { ...saved, pinned: true, priority: true, createdAt: 1000 },
      { ...saved, id: saved.id.replace('a', '0') },
    ],
  };
  assert.ok(validPreferences(upgraded));
  const next = nextPreferences(legacy, upgraded);
  assert.equal(next.revision, 1);
  assert.equal(nextPreferences(next, upgraded), null);
  assert.deepEqual(next.players, upgraded.players);
  for (const field of [
    { id: [saved.id] },
    { pinned: 1 },
    { priority: 'no' },
    { createdAt: -1 },
    { owner: 'bob' },
  ])
    assert.equal(validPreferences({ ...legacy, players: [{ ...saved, ...field }] }), false);
  assert.equal(
    validPreferences({ ...legacy, players: [saved, { ...saved, id: saved.id.toUpperCase() }] }),
    false
  );
  const list = Array.from({ length: 31 }, (_, i) => ({
    ...saved,
    id: saved.id.slice(0, -2) + String(i).padStart(2, '0'),
  }));
  assert.ok(validPreferences({ ...legacy, players: list.slice(1), teams: list.slice(1) }));
  assert.equal(validPreferences({ ...legacy, players: list }), false);
});
test('Reordering stays inside pin groups and undo preserves metadata', () => {
  const list = [{ id: 'a' }, { id: 'b', pinned: true, priority: true, createdAt: 3 }, { id: 'c' }];
  assert.equal(normalize('  DONČIĆ '), 'doncic');
  assert.equal(normalize('Şengün'), 'sengun');
  assert.equal(moveFollow(list, 'a', 'b'), list);
  const next = moveFollow(list, 'a', 'c');
  assert.deepEqual(
    orderedFollows(next).map((x) => x.id),
    ['b', 'c', 'a']
  );
  assert.deepEqual(restoreFollow([next[0], next[2]], list[1], 1), next);
  assert.equal(restoreFollow(list, list[1], 1), list);
});
test('A conflicting save restores the server snapshot and drops queued stale changes', async () => {
  const initial = defaultPreferences(),
    current = { ...initial, players: [saved] };
  const events = [];
  const w = preferenceWriter(
    initial,
    async () => {
      throw Object.assign(Error('changed'), { current });
    },
    (p, state) => events.push([p, state])
  );
  w.update({ ...initial, theme: 'dark' }, true);
  w.update({ ...initial, theme: 'system' }, true);
  await Promise.resolve();
  assert.deepEqual(events.at(-1), [current, 'error']);
});
const a = { id: 'teamA', alias: 'LAL' },
  b = { id: 'teamB', alias: 'BOS' },
  c = { id: 'teamC', alias: 'SAC' };
const game = (id, status, time, home = a, away = b) => ({
  id,
  scheduled: new Date(time).toISOString(),
  home,
  away,
  status,
});
test('Watchlist groups teammates and rivals, respects game priority, filters bad statuses and merges live scores', () => {
  const live = game('live', 'inprogress', 1000);
  const games = schedule(
    [
      game('up', 'scheduled', 5000),
      live,
      game('old', 'closed', 2000),
      game('new', 'closed', 3000),
      game('priority', 'scheduled', 6000, c, b),
      game('gone', 'scheduled', 1200),
      ...['postponed', 'unavailable', 'cancelled'].map((x) => game(x, x, 5000)),
    ],
    [
      { ...live, clock: '1:09' },
      { ...live, status: 'scheduled' },
    ],
    4000
  );
  const list = watchlist(
    games,
    [{ club: a }, { club: a }],
    [{ club: b }, { club: c, priority: true }]
  );
  assert.deepEqual(
    list.map((x) => x.g.id),
    ['priority', 'live', 'up', 'new', 'old']
  );
  assert.equal(list[1].related.length, 3);
  assert.equal(list[1].g.clock, '1:09');
});
test('Use last five recorded games and shared prediction model, with additive quarter tenths', () => {
  const average = {
    minutes: 30,
    points: 19,
    rebounds: 6,
    assists: 4,
    offensive_rebounds: 1,
    defensive_rebounds: 5,
    two_points_made: 5,
    two_points_att: 10,
    three_points_made: 2,
    three_points_att: 6,
    free_throws_made: 3,
    free_throws_att: 4,
  };
  const player = { ...saved, average, records: new Map([[a.id, { average }]]) };
  const data = {
    players: [player],
    teams: [a, b],
    injuries: [],
    teamData: new Map(),
    standings: [],
  };
  const games = Array.from({ length: 6 }, (_, i) => game(String(i), 'closed', i * 86400000));
  games.push(game('next', 'scheduled', 7 * 86400000));
  const lines = new Map(
    games
      .slice(0, 6)
      .map((g, i) => [g.id, new Map([[player.id, { pts: 10 + i, min: 30, three: i % 2 }]])])
  );
  const rows = personalized({ players: [saved], teams: [b] }, data, games, lines);
  assert.equal(rows.players[0].avg, 13);
  const [p] = projections(rows.players, data);
  assert.equal(p.weight, 0.35);
  assert.equal(p.model.match.factors.two, 1);
  for (const key of ['pts', 'reb', 'ast', 'three', 'ta', 'min']) {
    const parts = roundedPeriods(p.model, key);
    assert.equal(parts.length, 4);
    assert.equal(
      Math.round(parts.reduce((a, b) => a + b, 0) * 10),
      Math.round(p.model.full[key] * 10)
    );
  }
  assert.equal(projections([{ ...p, next: null }], data).length, 0);
  assert.equal(
    projections([{ ...p, recent: p.recent.slice(-1) }], data)[0].weight.toFixed(2),
    '0.07'
  );
});
