import test from 'node:test';
import assert from 'node:assert/strict';
import { indexGame, empty } from '../../frontend/pages/live-replay/history.js';
import { shooting, playerState, qualifies } from '../../frontend/pages/live-replay/performance.js';

const club = (id) => ({
  id,
  players: Array.from({ length: 6 }, (_, i) => ({ id: id + i, starter: i < 5 })),
});
const away = club('a'),
  home = club('h');
const event = (type, props = {}) => ({
  statistics: [{ type, team: away, player: away.players[0], ...props }],
});
const shot = (made, three_point_shot = false) => event('fieldgoal', { made, three_point_shot });
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
function game(events) {
  return indexGame(
    {
      home,
      away,
      periods: [
        {
          number: 1,
          events: events.map((e, i) => ({
            id: String(i),
            sequence: i,
            clock: '11:' + String(59 - i).padStart(2, '0'),
            ...e,
          })),
        },
      ],
    },
    { home, away }
  );
}
const at = (g, i) => playerState(g.at(g.events[i].t), 'a0');
test('Streaks survive free throws, end on opposite shots and rewind to the right activation', () => {
  const g = game([
    ...repeat(3, () => shot(true)),
    event('freethrow', { made: false }),
    shot(true),
    ...repeat(5, () => shot(false)),
    shot(true),
    ...repeat(3, () => shot(true)),
  ]);
  assert.deepEqual(at(g, 13).times, { fire: g.total });
  assert.deepEqual(at(g, 10).times, {});
  assert.deepEqual(at(g, 9).times, { ice: g.events[9].t });
  assert.deepEqual(at(g, 8).times, {});
  assert.deepEqual(at(g, 4).times, { fire: g.events[4].t });
  assert.deepEqual(at(g, 3).times, {});
  assert.deepEqual(playerState(g.at(0), 'a0').times, {});
});
test('26 to 29 points fires at the scoring play even after missed shots and corrections', () => {
  const g = game([
    ...repeat(13, () => shot(true)),
    shot(false),
    shot(true, true),
    { ...shot(true), id: 'corrected', updated: '2026-01-01' },
    { id: 'corrected', updated: '2026-02-01', overturned: true },
  ]);
  assert.equal(g.events.length, 15);
  assert.equal(at(g, 14).a.pts, 29);
  assert.equal(at(g, 14).times.fire, g.total);
  assert.equal(at(g, 13).a.pts, 26);
  assert.equal(at(g, 13).times.fire, undefined);
});
test('Simultaneous effects follow priority, including defensive alternatives and split boards', () => {
  const g = game([
    ...repeat(5, () => shot(true)),
    ...repeat(10, (i) => event('rebound', { rebound_type: i < 4 ? 'offensive' : 'defensive' })),
    ...repeat(10, () => event('assist')),
    ...repeat(3, () => event('block')),
  ]);
  assert.equal(at(g, 13).times.glass, undefined);
  assert.equal(at(g, 22).times.bolt, undefined);
  assert.equal(at(g, 23).times.crown, undefined);
  const state = at(g, 27);
  assert.deepEqual(
    state.active.map((f) => f.key),
    ['crown', 'fire', 'shield', 'bolt', 'glass']
  );
  assert.equal(state.times.bolt, g.events[23].t);
  assert.equal(state.times.crown, g.events[24].t);
  assert.equal(state.a.oreb, 4);
  assert.equal(state.a.dreb, 6);
  assert.ok(qualifies({ ...empty(), stl: 3 }).shield);
  assert.equal(qualifies({ ...empty(), stl: 2, blk: 2 }).shield, false);
});
test('Workload crosses between plays, excluding bench intervals and including OT', () => {
  const sub = (i, j, clock) => ({
    event_type: 'substitution',
    clock,
    attribution: away,
    player_out: away.players[i],
    player_in: away.players[j],
  });
  const periods = [
    { number: 1, events: [sub(0, 5, '10:00'), sub(5, 0, '06:00'), { clock: '0:00' }] },
    ...[2, 3, 4].map((number) => ({ number, events: [{ clock: '12:00' }, { clock: '00:00' }] })),
    { type: 'overtime', number: 1, events: [{ clock: '05:00' }, { clock: '00:00' }] },
  ];
  const g = indexGame({ home, away, periods }, { home, away });
  const t = g.events[7].t + 360;
  for (const time of [t + 10, g.total, t, t - 0.1]) {
    const s = playerState(g.at(time), 'a0');
    assert.equal(s.times.drops, time < t ? undefined : t);
  }
  assert.equal(at(g, 10).min, 49 * 60);
  const incomplete = indexGame({ home, away, periods });
  assert.equal(playerState(incomplete.at(incomplete.total), 'a0').min, null);
});
test('Shooting denominators, including TS and empty attempts', () => {
  assert.ok(shooting(empty()).every((r) => r.pct === null));
  const a = at(
    game([shot(true, true), shot(false, true), shot(true), event('freethrow', { made: true })]),
    3
  ).a;
  const rows = shooting(a);
  assert.deepEqual(
    rows.slice(0, 4).map((r) => [r.made, r.attempts]),
    [
      [2, 3],
      [1, 1],
      [1, 2],
      [1, 1],
    ]
  );
  assert.equal(rows[4].pct, 600 / (2 * (3 + 0.44)));
});
