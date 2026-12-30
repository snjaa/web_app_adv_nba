import test from 'node:test';
import assert from 'node:assert/strict';
import {
  comparisonGroups,
  teamValues,
  summarize,
  recentMeetings,
} from '../../frontend/pages/data-explorer/comparison-model.js';

test('comparison excludes missing and tied values from leads and rewards fewer turnovers', () => {
  const { Overview, Defense, Shooting } = comparisonGroups(
    { points: 0, rebounds: 8.04, turnovers: 9, allowed: 100 },
    { points: 0, rebounds: 8.01, turnovers: 11, assists: 10, allowed: 103 }
  );
  assert.deepEqual(Overview[0].widths, [0, 0]);
  assert.equal(Overview[2].diff, null);
  assert.equal(Defense[0].winner, 0);
  assert.equal(Shooting, undefined);
  const result = summarize(Overview);
  // Opponent points is now shared by Overview and Defense.
  assert.equal(result.count, 4);
  assert.equal(result.ties, 2);
  assert.deepEqual(result.leads, [2, 0]);
  assert.equal(result.insights[0].key, 'turnovers');
});

test('percentages, ratings, pace and missing averages use the appropriate units', () => {
  const left = teamValues({
    own_record: {
      total: {
        points: 1200,
        minutes: 2400,
        possessions: 1000,
        opponent_possessions: 980,
        net_rating: -5,
        field_goals_pct: 0.44,
        defensive_rating: 110,
      },
    },
  });
  assert.equal(left.points, undefined);
  assert.equal(left.pace, 99);
  const { Advanced, Shooting } = comparisonGroups(left, {
    net_rating: -2,
    field_goals_pct: 0.45,
    defensive_rating: 109,
    pace: 97,
  });
  assert.equal(Shooting[0].diff, 1);
  assert.deepEqual(
    Advanced.map((r) => r.winner),
    [1, 1, null]
  );
  assert.deepEqual(Advanced[1].widths, [0, 60]);
  assert.equal(summarize(Advanced).count, 2);
});

test('history matches either venue and ignores unfinished, unrelated and incomplete games', () => {
  const game = {
    scheduled: '2026-01-01',
    status: 'closed',
    away: { id: 'b' },
    home: { id: 'a' },
    home_points: 101,
    away_points: 102,
  };
  const games = Array.from({ length: 6 }, (_, i) => ({
    ...game,
    scheduled: '2026-01-0' + (i + 1),
  }));
  const results = recentMeetings(
    [
      ...games,
      { ...game, status: 'live', scheduled: '2026-02-01' },
      { ...game, scheduled: '2026-02-02', away_points: null },
      { ...game, scheduled: '2026-02-03', home: { id: 'x' } },
    ],
    'b',
    'a'
  );
  assert.equal(results.length, 5);
  assert.deepEqual(results[0], { scheduled: '2026-01-06', scores: [102, 101] });
});

test('duels use per-game player totals and combine shooting attempts across teams', async () => {
  const { combine } = await import('../../frontend/pages/data-explorer/statistics.js');
  const { playerValues } = await import('../../frontend/pages/data-explorer/comparison-model.js');
  const player = combine([
    {
      total: {
        games_played: 2,
        points: 15,
        field_goals_att: 10,
        field_goals_made: 6,
        three_points_made: 2,
        true_shooting_att: 12,
        offensive_rebounds: 4,
      },
    },
    {
      total: {
        games_played: 1,
        points: 5,
        field_goals_att: 6,
        field_goals_made: 2,
        three_points_made: 0,
        true_shooting_att: 8,
        offensive_rebounds: 2,
      },
    },
  ]);
  const rows = comparisonGroups(playerValues(player), {}, 'player');
  assert.equal(rows.Offense.find((r) => r.key === 'off_rebounds').values[0], 2);
  assert.equal(rows.Shooting.find((r) => r.key === 'three_points_made').values[0], 0.7);
  assert.deepEqual(
    rows.Advanced.map((r) => r.values[0]),
    [50, 56.3]
  );
  assert.equal(summarize(rows.Overview).count, 0);
});

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import {
  extract,
  aggregate,
  schedule,
  history,
  zone,
} from '../../frontend/pages/data-explorer/compare-history.js';
import { dimensions, zoneStats } from '../../frontend/pages/data-explorer/comparison-charts.js';
import { variation } from '../../frontend/pages/data-explorer/comparison-more.js';

test('neutral opportunities are not leads, and shooting, lower opponent rates and records use distinct units', () => {
  const a = teamValues(
    {
      own_record: { total: { games_played: 2, field_goals_made: 6, field_goals_att: 15 } },
      opponents: { total: { field_goals_made: 10, field_goals_att: 25 } },
    },
    { records: [{ record_type: 'road', wins: 3, losses: 1 }] }
  );
  const b = { ...a, formats: {}, field_goals_att: 25, opp_fg_pct: 0.51, road_pct: 0.5 };
  const { Overview, Shooting, Defense } = comparisonGroups(a, b);
  assert.deepEqual(Overview.find((r) => r.key === 'road_pct').display, ['3–1', '50.0%']);
  assert.equal(Defense[0].winner, 0);
  assert.equal(Shooting[0].values[0], 40);
  assert.equal(Shooting.find((r) => r.key === 'field_goals_att').winner, null);
  assert.deepEqual(summarize(Shooting).leads, [0, 0]);
  assert.equal(
    summarize(comparisonGroups({ minutes: 25 }, { minutes: 20 }, 'player').Overview).count,
    0
  );
  assert.equal(
    teamValues({ own_record: { total: { free_throws_att: 0, free_throws_made: 0 } } })
      .free_throws_pct,
    null
  );
});
test('shared percentiles reverse points conceded and center ties, while consistency uses population variance', () => {
  const values = [
    { allowed: 87, points: 90 },
    { allowed: 95, points: 90 },
  ];
  const dims = dimensions(values, values, 'team');
  assert.deepEqual(dims[1].ranks, [0.75, 0.25]);
  assert.deepEqual(dims[0].ranks, [0.5, 0.5]);
  assert.deepEqual(dims[2].ranks, [null, null]);
  assert.equal(variation([1, 3])['Std. deviation'], 1);
  assert.equal(variation([7])['Std. deviation'], null);
  assert.equal(variation([1, 2, 4, 9]).Median, 3);
});
test('final replay reconciles both overtime periods, rotations, missing appearances, zone counts and pooled rates', async (t) => {
  const sql = readFileSync(
    new URL('../../migrations/0002_nba_snapshot.sql', import.meta.url),
    'utf8'
  );
  const chunks = [...sql.matchAll(/VALUES \('games\/[^']+\/pbp.json', \d+, X'([^']+)'/g)].map((m) =>
    Buffer.from(m[1], 'hex')
  );
  const pbp = JSON.parse(gunzipSync(Buffer.concat(chunks)));
  const game = extract(pbp);
  assert.throws(() => extract({ ...pbp, status: 'inprogress' }));
  assert.throws(() => extract({ ...pbp, periods: pbp.periods.slice(0, 4) }));
  assert.deepEqual(game.scores, [124, 125]);
  assert.equal(zone({ xy: null }), null);
  assert.equal(zone({ xy: [5.25, 25], right: false, shot: {} }), 0);
  assert.equal(zone({ xy: [88.75, 25], right: true, shot: {} }), 0);
  for (const [k, id] of game.ids.entries()) {
    const season = aggregate([game], id);
    assert.equal(aggregate([game], id, [1, 2, 3, 4]).points, 104);
    assert.equal(season.points, game.scores[k]);
    assert.equal(aggregate([game], id, [4]).games_played, undefined);
    assert.equal(season.field_goals_pct, season.field_goals_made / season.field_goals_att);
    assert.equal(
      zoneStats(season, season, true).reduce((n, s) => n + s.a, 0),
      season.attempts
    );
    const players = Object.keys(game.entries).filter(
      (p) => game.entries[p].k === k && !game.entries[p].team
    );
    for (const q of [1, 2, 3, 4, 5, 6]) {
      const minutes = players.reduce((n, p) => n + (aggregate([game], p, [q]).minutes || 0), 0);
      assert.ok(Math.abs(minutes - (q > 4 ? 25 : 60)) < 0.01);
    }
  }
  assert.deepEqual(aggregate([game], 'absent', [1]), { count: 0, shots: [] });
  const sides = game.ids.map((id) => ({ ids: [id] }));
  const games = schedule([pbp, pbp, { ...pbp, id: 'next', status: 'scheduled' }], sides, 5);
  assert.equal(games.length, 1);
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: pbp }));
  const controller = new AbortController();
  for (let i = 0; i < 2; i++)
    assert.equal((await history(games, controller.signal, true, () => {})).length, 1);
  assert.equal(fetch.mock.callCount(), 1);
  controller.abort();
  await assert.rejects(history(games, controller.signal, true, () => {}));
});
