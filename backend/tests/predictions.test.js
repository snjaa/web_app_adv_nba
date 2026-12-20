import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  matchupData,
  project,
  seasonAverages,
} from '../../frontend/pages/data-explorer/projection-model.js';

test('Season archive matchup uses published PPG and scales only scoring', () => {
  const average = {
    points: 33.5,
    three_points_made: 3.97,
    two_points_made: 6.86,
    free_throws_made: 7.86,
    assists: 8.3,
  };
  const player = { average: { points: 2143 / 64 }, records: new Map([['LAL', { average }]]) };
  const result = project(seasonAverages(player), 119.63, 115.60866666666669);
  assert.equal(result.factor.toFixed(3), '1.035');
  assert.deepEqual(
    result.scoring.map((r) => r.projected.toFixed(r.decimals)),
    ['34.7', '4.11', '7.10', '8.13']
  );
  assert.equal(result.scoring[0].change.toFixed(1), '1.2');
  assert.equal(result.other.length, 6);
  assert.equal(result.other[1].projected, 8.3);
  assert.equal(result.other[0].projected, null);
});
test('Opponent ordering, standings fallback and complete league mean', () => {
  const teams = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const feeds = new Map([
    ['a', { opponents: { average: { points: 130 } } }],
    ['c', { opponents: { average: { points: 100 } } }],
  ]);
  assert.equal(matchupData(teams, feeds, []).mean, null);
  const league = matchupData(teams, feeds, [
    { id: 'a', points_against: 125 },
    { id: 'b', points_against: 115 },
  ]);
  assert.deepEqual(
    league.ranked.map((t) => t.id),
    ['c', 'b', 'a']
  );
  assert.equal(league.mean, 115);
  for (const t of league.ranked)
    assert.ok(t.allowed > league.baseline && t.allowed <= league.baseline + league.range);
});
test('Cap the factor, preserve zero and omit missing inputs', () => {
  assert.equal(project({}, 80, 100).factor, 0.85);
  assert.equal(project({}, 140, 100).factor, 1.15);
  assert.equal(project({ points: 0 }, 100, 100).scoring[0].projected, 0);
  for (const v of [null, undefined, Infinity, NaN, 0]) {
    assert.equal(project({ points: 20 }, v, 100).scoring[0].projected, null);
    assert.equal(project({ points: 20 }, 100, v).scoring[0].projected, null);
  }
});
test('Multi-team players use combined averages and omit incomplete stats', () => {
  const player = {
    average: { points: 20, rebounds: 6 },
    records: new Map([
      ['a', { total: { games_played: 1, points: 10 } }],
      ['b', { total: { games_played: 2, points: 50, rebounds: 18 } }],
    ]),
  };
  assert.deepEqual(seasonAverages(player), { points: 20, rebounds: null });
});
