import test from 'node:test';
import assert from 'node:assert/strict';
import { indexGame } from '../../frontend/pages/live-replay/history.js';
import { reconstruction, stature } from '../../frontend/pages/live-replay/arena3d/motion.js';
import {
  arc,
  passPath,
  shotPath,
  flightTime,
  bounce,
  radius,
  gravity,
  hoop,
  impact,
} from '../../frontend/pages/live-replay/arena3d/physics.js';
import { uniforms } from '../../frontend/pages/live-replay/arena3d/venue.js';
import { teams, contrast } from '../../frontend/js/core/theme.js';

const side = (id) => ({
  id,
  players: Array.from({ length: 6 }, (_, i) => ({
    id: id + i,
    starter: i < 5,
    jersey_number: String(i),
  })),
});
const away = side('a'),
  home = side('h');
function game(reboundClock = '11:41') {
  const score = { away_points: 3, home_points: 0 };
  const events = [
    { event_type: 'startperiod', clock: '12:00', away_points: 0, home_points: 0 },
    {
      event_type: 'threepointmade',
      clock: '11:52',
      attribution: { id: 'a', team_basket: 'right' },
      location: { coord_x: 745, coord_y: 300 },
      statistics: [
        {
          type: 'fieldgoal',
          team: away,
          player: away.players[2],
          made: true,
          three_point_shot: true,
        },
        { type: 'assist', team: away, player: away.players[1] },
      ],
      tracking: { players: [{ id: 'a4', location: { coord_x: 700, coord_y: 160 } }] },
    },
    {
      event_type: 'twopointmiss',
      clock: '11:42',
      attribution: { id: 'h', team_basket: 'left' },
      location: { coord_x: 130, coord_y: 264 },
      statistics: [
        { type: 'fieldgoal', team: home, player: home.players[3], made: false, shot_type: 'layup' },
      ],
    },
    {
      event_type: 'rebound',
      clock: reboundClock,
      statistics: [{ type: 'rebound', team: away, player: away.players[2] }],
    },
    {
      event_type: 'substitution',
      clock: reboundClock,
      attribution: away,
      player_out: away.players[2],
      player_in: away.players[5],
    },
    {
      event_type: 'twopointmade',
      clock: '11:31',
      away_points: 5,
      statistics: [
        { type: 'fieldgoal', team: away, player: away.players[5], made: true, shot_type: 'dunk' },
      ],
      location: { coord_x: 1065, coord_y: 336 },
    },
  ];
  return indexGame(
    {
      away,
      home,
      periods: [
        {
          number: 1,
          events: events.map((e, i) => ({ id: 'e' + i, sequence: i + 1, ...score, ...e })),
        },
      ],
    },
    { away, home }
  );
}
test('Court units, gravity, rim, floor and pass endpoints', () => {
  assert.equal(gravity, 32.174);
  assert.deepEqual(hoop({ right: true }), [88.75, 10, 0]);
  const a = [10, 4, 0],
    b = [35, 4, 5];
  assert.equal(arc(a, b, 1, 0.5)[1], 4 + gravity / 8);
  assert.equal(bounce(1), radius);
  assert.ok(bounce(0.5) > 3);
  for (const type of ['chest', 'bounce', 'overhead', 'lob', 'alley']) {
    assert.deepEqual(passPath(a, b, 0.8, 0, type), a);
    assert.deepEqual(passPath(a, b, 0.8, 0.8, type), b);
  }
  assert.ok(Math.abs(passPath(a, b, 1, 0.53, 'bounce')[1] - radius) < 1e-6);
});
test('Flight length and recorded outcomes are authoritative', () => {
  const { events: e } = game();
  const times = [1, 2, 5].map((i) => flightTime(e[i], [e[i].xy[0], 0, 0]));
  assert.ok(times[0] > times[1] && times[1] > times[2]);
  for (const i of [1, 2, 5]) {
    const x = e[i];
    assert.deepEqual(shotPath(x, [30, 9, 0], 1, 1), impact(x));
    assert.equal(impact(x)[0] === hoop(x)[0], x.shot.made);
  }
});
test('Deterministic scrubbing, recorded locations, accurate roster, no future stats', () => {
  const g = game(),
    scene = reconstruction(g),
    e = g.events;
  const snapshot = (t) => scene(g.at(t));
  const before = snapshot(e[1].t - 0.33);
  assert.equal(before.type, 'shot');
  assert.deepEqual(g.at(e[1].t - 0.01).e.score, [0, 0]);
  assert.deepEqual(g.at(e[1].t).e.score, [3, 0]);
  assert.equal(g.at(e[1].t - 0.01).rows.get('a2').pts, 0);
  assert.equal(g.at(e[1].t).rows.get('a2').pts, 3);
  assert.deepEqual(snapshot(e[1].t).players[4].p, [700 / 12, 0, 160 / 12 - 25]);
  assert.deepEqual(snapshot(e[1].t).players[2].p, [745 / 12, 0, 0]);
  assert.equal(snapshot(e[2].t + 0.24).type, 'rebound');
  assert.ok(g.at(e[4].t - 0.02).e.line.includes('a2'));
  assert.ok(g.at(e[4].t).e.line.includes('a5'));
  assert.ok(snapshot(e[5].t - 0.12).players[2].air > 2);
  assert.deepEqual(snapshot(e[1].t - 0.33).ball, before.ball);
  for (const action of e) {
    const a = snapshot(action.t - 0.00001),
      b = snapshot(action.t);
    assert.ok(a.ball.every((n, i) => Math.abs(n - b.ball[i]) < 0.01));
  }
  for (let time = 0; time < g.total; time += 0.075) {
    const sc = snapshot(time);
    assert.equal(sc.players.length, 10);
    assert.ok(sc.ball.every(Number.isFinite) && sc.ball[1] >= radius - 0.0001);
    for (const { p, forward } of sc.players) {
      assert.ok(forward.every(Number.isFinite));
      assert.ok(p[0] >= 0 && p[0] <= 94 && Math.abs(p[2]) <= 25);
    }
  }
});
test('Uniform contrast for every matchup and height fallback without profiles', () => {
  assert.ok(stature({ position: 'C' }) > stature({ position: 'PG' }));
  assert.ok(stature({ height: 82 }) > stature({ height: 78 }));
  for (const a of teams.values())
    for (const b of teams.values()) {
      const [road, host] = uniforms([a, b]);
      assert.ok(contrast(road.shirt, host.shirt) > 2.7);
      for (const kit of [road, host]) assert.ok(contrast(kit.shirt, kit.ink) > 3);
    }
});

test('The rebounder lands during a delayed call and a side dunk reaches the rim', () => {
  const g = game('11:39');
  const render = reconstruction(g);
  const miss = g.events[2],
    board = g.events[3],
    dunk = g.events[5];
  const caught = render(g.at(miss.t + 0.92));
  assert.ok(caught.players[2].air > 1);
  assert.ok(caught.ball[1] > 8);
  const landed = render(g.at(board.t - 0.01));
  assert.equal(landed.players[2].air, 0);
  assert.ok(landed.ball[1] < 4);
  const [x, , z] = render(g.at(dunk.t)).players[2].p;
  assert.ok(Math.hypot(x - hoop(dunk)[0], z) < 1.6);
  assert.deepEqual(dunk.xy, [1065 / 12, 336 / 12]);
});
