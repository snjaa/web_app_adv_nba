import test from 'node:test';
import assert from 'node:assert/strict';
import {
  careerRows,
  change,
  playerLine,
  rosterRows,
  teamGames,
  teamLine,
} from '../../frontend/pages/data-explorer/detail-model.js';
import { sortRows } from '../../frontend/pages/data-explorer/directory-model.js';
import { queueReplay, takeReplay } from '../../frontend/pages/live-replay/game-feed.js';

test('Career rows pool stints by games and attempts, keeping identities and competitions separate', () => {
  const teams = [
    {
      alias: 'A',
      total: {
        games_played: 1,
        points: 9,
        rebounds: 2,
        assists: 4,
        turnovers: 0,
        field_goals_made: 3,
        field_goals_att: 4,
        three_points_made: 1,
        three_points_att: 1,
        free_throws_att: 2,
        usage_pct: 23,
        blocks: 1,
      },
    },
    {
      alias: 'B',
      total: {
        games_played: 3,
        points: 31,
        rebounds: 14,
        assists: 8,
        turnovers: 3,
        field_goals_made: 9,
        field_goals_att: 21,
        three_points_made: 3,
        three_points_att: 9,
        free_throws_att: 10,
        usage_pct: 18,
      },
    },
  ];
  const [row] = careerRows(
    [
      { year: 2024, type: 'REG', teams },
      { year: 2024, type: 'PST', teams },
    ],
    'REG'
  );
  assert.equal(row.team, 'A / B');
  assert.equal(row.points, 10);
  assert.equal(row.pra, 17);
  assert.equal(row.field_goals_pct, 12 / 25);
  assert.equal(row.two_points_pct, 8 / 15);
  assert.equal(row.three_points_pct, 0.4);
  assert.equal(row.ato, 4);
  assert.equal(row.effective_fg_pct, 14 / 25);
  assert.equal(row.true_shooting_pct, 40 / (2 * (25 + 0.44 * 12)));
  assert.equal(row.usage_pct, undefined);
  assert.equal(row.blocks, undefined);
  assert.equal(playerLine(teams.slice(0, 1)).usage_pct, 0.23);
});
test('Missing attempts and denominators never become fabricated percentages', () => {
  const row = playerLine([
    {
      total: {
        games_played: 2,
        field_goals_made: 0,
        field_goals_att: 0,
        field_goals_pct: 0,
        free_throws_made: 0,
        free_throws_att: 0,
        points: 0,
        assists: 3,
        turnovers: 0,
      },
    },
  ]);
  assert.equal(row.true_shooting_pct, null);
  assert.equal(row.field_goals_pct, null);
  assert.equal(row.ato, null);
  assert.equal(row.points, 0);
  assert.equal(change(3, undefined, 'points'), null);
  assert.deepEqual(change(1.1, 1.3, 'turnovers'), { delta: -0.2, good: true });
  assert.equal(change(1.1, 1.3, 'points').good, false);
});
test('Roster joins by player ID, preserves current metadata and leaves missing stats last', () => {
  const profile = {
    players: [
      { id: 'a', status: 'ACT', jersey_number: '0' },
      { id: 'b', status: 'INA' },
      { id: 'c', two_way: true },
    ],
  };
  const stats = {
    players: [
      { id: 'c', average: { points: 12 } },
      { id: 'a', jersey_number: '2', average: { points: 3 } },
      { id: 'former' },
    ],
  };
  const rows = rosterRows(profile, stats, [{ id: 'a', injuries: [{ status: 'Questionable' }] }]);
  assert.deepEqual(
    rows.map((p) => p.status),
    ['Questionable', 'Inactive', 'Two-way']
  );
  assert.equal(rows[0].jersey, '0');
  assert.deepEqual(
    sortRows(rows, 'points', true).map((p) => p.player.id),
    ['c', 'a', 'b']
  );
  assert.deepEqual(
    sortRows(rows, 'points', false).map((p) => p.player.id),
    ['a', 'c', 'b']
  );
});
test('Team season efficiency uses possessions, rebound opportunities and scores from matching sides', () => {
  const row = teamLine({
    own_record: {
      total: {
        points: 230,
        games_played: 2,
        possessions: 200,
        opponent_possessions: 201,
        minutes: 480,
        offensive_rebounds: 20,
        defensive_rebounds: 60,
      },
    },
    opponents: {
      total: { points: 210, games_played: 2, offensive_rebounds: 15, defensive_rebounds: 80 },
    },
  });
  assert.equal(row.margin, 10);
  assert.equal(row.offensive_rating, 115);
  assert.equal(row.defensive_rating, 21000 / 201);
  assert.equal(row.net_rating, 115 - 21000 / 201);
  assert.equal(row.ore_pct, 0.2);
  assert.equal(row.dre_pct, 0.8);
  assert.equal(row.pace, 100.25);
});
test('Final games use the selected side, retain missing scores and hand off a replay only once', () => {
  const game = {
    id: 'a',
    scheduled: '2025-01-01',
    status: 'closed',
    home: { id: 'x', points: 121 },
    away: { id: 'y', points: 115 },
  };
  const rows = teamGames(
    [
      game,
      { ...game, id: 'b', status: 'scheduled' },
      { ...game, id: 'c', scheduled: '2025-01-02', home: { id: 'x' } },
    ],
    'y'
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].result, null);
  assert.equal(rows[1].venue, 'Away');
  assert.equal(rows[1].diff, -6);
  assert.equal(rows[1].result, 'L');
  assert.equal(teamGames([game], 'x')[0].result, 'W');
  queueReplay(game, '2024', 'REG');
  assert.deepEqual(takeReplay(), { game, year: '2024', stage: 'REG' });
  assert.equal(takeReplay(), null);
});
