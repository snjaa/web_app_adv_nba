import test from 'node:test';
import assert from 'node:assert/strict';
import { indexGame, clips, matches } from '../../frontend/pages/live-replay/history.js';
import { planMotion, motion } from '../../frontend/pages/live-replay/movement.js';

const lineup = (k) =>
  Array.from({ length: 6 }, (_, i) => ({ id: k + i, starter: i < 5, jersey_number: String(i) }));
const away = { id: 'a', players: lineup('a') },
  home = { id: 'h', players: lineup('h') };
const shot = {
  id: 'shot',
  sequence: 2,
  clock: '11:30',
  event_type: 'threepointmade',
  attribution: { id: 'a', team_basket: 'right' },
  away_points: 3,
  home_points: 0,
  location: { coord_x: 760, coord_y: 200 },
  statistics: [
    { type: 'fieldgoal', player: away.players[1], team: away, made: true, three_point_shot: true },
    { type: 'assist', team: away, player: away.players[0] },
  ],
};
function fixture() {
  return indexGame(
    {
      home,
      away,
      deleted_events: [{ id: 'remove' }],
      periods: [
        {
          number: 1,
          events: [
            { ...shot, id: 'remove' },
            { ...shot, away_points: 2, updated: '2025-01-01' },
            { ...shot, updated: '2025-01-02' },
            {
              id: 'change',
              sequence: 3,
              event_type: 'substitution',
              attribution: away,
              player_in: away.players[5],
              player_out: away.players[0],
              clock: '11:30',
            },
            {
              id: 'miss',
              sequence: 4,
              event_type: 'twopointmiss',
              clock: '11:09',
              statistics: [{ type: 'fieldgoal', team: home, player: home.players[1], made: false }],
            },
          ],
        },
        {
          type: 'overtime',
          number: 1,
          events: [
            {
              id: 'ot',
              sequence: 5,
              clock: '04:51',
              event_type: 'rebound',
              statistics: [{ type: 'rebound', team: away, player: away.players[4] }],
            },
          ],
        },
      ],
    },
    { home, away }
  );
}
test('Replay indexes corrections, deleted events, equal clocks and OT in provider order', () => {
  const g = fixture();
  assert.equal(g.events.length, 4);
  const [a, b] = g.events;
  assert.deepEqual(g.at(0).e.score, [0, 0]);
  assert.deepEqual(g.at(a.t).e.score, [3, 0]);
  assert.equal(g.at(a.t).rows.get('a1').pts, 3);
  assert.equal(g.at(a.t).rows.get('a0').ast, 1);
  assert.ok(b.t > a.t);
  assert.equal(b.left, a.left);
  assert.equal(g.at(g.total).e.q, 5);
  assert.equal(g.at(g.total).rows.get('a4').reb, 1);
  assert.equal(g.at(a.t - 1).rows.get('a1').pts, 0);
  assert.equal(g.at(a.t).rows.get('a4').reb, 0);
  assert.equal(g.at(g.total).totals[1].fga, 1);
  assert.equal(g.events[2].xy, undefined);
  assert.ok(matches(a, 2));
  assert.ok(matches(a, 5));
  assert.equal(clips([a, b]).length, 1);
});
test('Replay rewinds substitutions without duplicates and interpolates deterministically', () => {
  const g = fixture();
  planMotion(g);
  const [a, b] = g.events;
  for (const e of g.events) assert.equal(new Set(e.line).size, 10);
  assert.ok(!g.at(b.t).e.line.includes('a0'));
  assert.ok(g.at(b.t).e.line.includes('a5'));
  assert.ok(g.at(a.t).e.line.includes('a0'));
  const f = motion(g.at(a.t - 0.3));
  assert.equal(f.kind, 'shot');
  assert.ok(f.ball[2] > 10);
  assert.equal(f.path.at(-1)[0], 88.75);
  assert.notDeepEqual(motion(g.at(5)).players, motion(g.at(9)).players);
  assert.equal(motion(g.at(g.events[2].t + 0.1)).kind, 'rebound');
  assert.deepEqual(motion(g.at(a.t - 0.3)), f);
});
test('Incomplete lineups use ten separate unconfirmed markers', () => {
  const g = indexGame({
    periods: [
      {
        number: 1,
        events: [
          {
            clock: '12:00',
            on_court: {
              home: { players: [{ id: 'x' }, { id: 'x' }] },
              away: { players: [{ id: 'x' }] },
            },
          },
        ],
      },
    ],
  });
  const e = g.events[0];
  assert.equal(new Set(e.line).size, 10);
  assert.equal(e.verified, false);
  assert.throws(() => indexGame({ periods: [] }), /No recorded plays/);
});
