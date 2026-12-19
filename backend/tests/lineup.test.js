import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, contrast, generateTheme } from '../../frontend/js/core/theme.js';
import {
  buildLineups,
  eligiblePlayers,
  lineupAverages,
  lineupRows,
  roles,
  searchKey,
  matchupPalette,
} from '../../frontend/pages/data-explorer/lineup-model.js';

const roster = Array.from({ length: 30 }, (_, i) => ({
  id: String(i),
  primary_position: roles[i % 5],
  total: { games_played: 11 },
  average: {
    points: 10.04 + i,
    steals: 0,
    rebounds: 1,
    blocks: 0,
    turnovers: i,
    personal_fouls: 30 - i,
  },
}));

test('5v5 selects unique players at their positions, including in a partial pool', () => {
  for (const shuffle of [false, true]) {
    const players = eligiblePlayers(new Map(roster.map((p) => [p.id, p])));
    const result = buildLineups([...players, players[0]], shuffle);
    assert.equal(new Set(result.flat()).size, 10);
    result.forEach((side) =>
      assert.deepEqual(
        side.map((id) => roster[id].primary_position),
        roles
      )
    );
    const partial = buildLineups(players.slice(0, 7), shuffle);
    assert.equal(new Set(partial.flat().filter(Boolean)).size, 7);
    assert.equal(partial.flat().filter((id) => !id).length, 3);
  }
  assert.equal(searchKey('Dončić'), searchKey('Doncic'));
  assert.equal(searchKey('De’Aaron Fox'), searchKey('deaaronfox'));
});

test('5v5 sums unrounded averages, recognizes ties and missing values, and rewards fewer fouls and turnovers', () => {
  const pool = new Map(roster.map((p) => [p.id, p]));
  const ids = roster.map((p) => p.id);
  const sides = [ids.slice(0, 5), ids.slice(5, 10)];
  const rows = lineupRows(sides, pool, 'Overview');
  assert.equal(rows.length, 6);
  assert.equal(rows[0].values[0].toFixed(1), '60.2');
  assert.equal(rows[0].diff.toFixed(1), '25.0');
  assert.equal(rows[0].winner, 1);
  assert.equal(rows[0].widths[1], 100);
  assert.deepEqual(rows[3].values, [0, 0]);
  assert.equal(rows[3].winner, null);
  assert.equal(rows[5].winner, 0);
  assert.equal(lineupRows(sides, pool, 'Defense')[3].winner, 1);
  assert.equal(lineupRows(sides, pool, 'Offense')[2].diff, null);
  pool.set('0', { average: { points: null } });
  assert.deepEqual(lineupRows(sides, pool, 'Overview')[0].widths, [0, 0]);
  sides[0][0] = null;
  assert.deepEqual(lineupRows(sides, pool, 'Overview'), []);
  sides[0][0] = sides[1][0];
  assert.deepEqual(lineupRows(sides, pool, 'Overview'), []);
});

test('all 30 team palettes plus default preserve the home identity and readable opposing kits', () => {
  assert.equal(teams.size, 30);
  for (const team of [
    ...teams.values(),
    { alias: 'default', primary: '#5131ce', secondary: '#d8f563' },
  ]) {
    for (const dark of [false, true]) {
      const { primary, secondary, alias } = team;
      const surface =
        alias === 'default' ? (dark ? '#1c1e2a' : '#ffffff') : generateTheme(team, dark).surface;
      const p = matchupPalette(primary, secondary, surface);
      assert.equal(p.home, primary);
      assert.ok(contrast(p.home, p.away) >= (p.away === secondary ? 3.25 : 3.5), alias);
      assert.ok(contrast(p['home-print'], '#ffffff') >= 4.5, alias);
      assert.ok(contrast(p.ink, p.away) >= 4.5, alias);
      assert.ok(contrast(p.ink, '#000000') < 3, alias);
      for (const side of ['home', 'away']) {
        assert.ok(contrast(p[side + '-value'], surface) >= 4.5, alias);
        assert.ok(contrast(p[side + '-bar'], surface) >= 3, alias);
      }
      if (['LAL', 'GSW', 'BKN'].includes(alias)) assert.equal(p.away, secondary);
      if (alias === 'DAL') assert.equal(p.away, '#ffab59');
      if (alias === 'CHI') assert.equal(p.away, '#7fddff');
      if (alias === 'BOS') assert.match(p.away, /^#ffc/);
    }
  }
});

test('incomplete multi-team totals are not silently treated as zero', () => {
  const player = {
    average: { points: 12, blocks: 0 },
    records: new Map([
      ['first', { total: { games_played: 2, points: 24, blocks: 0 } }],
      ['next', { total: { games_played: 2, points: 24 } }],
    ]),
  };
  assert.equal(lineupAverages(player).blocks, null);
  assert.equal(lineupAverages(player).points, 12);
  assert.equal(player.average.blocks, 0);
});
