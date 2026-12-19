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
  assert.equal(result.count, 3);
  assert.equal(result.ties, 2);
  assert.deepEqual(result.leads, [1, 0]);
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
