import { clamp } from './history.js';
const mix = (a, b, u) => a + (b - a) * u;
const ease = (u) => u * u * (3 - 2 * u);
const between = (a, b, u) => [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2] || 0, b[2] || 0, u)];
const rim = (e) => [e.right ? 88.75 : 5.25, 25, 10];
const tip = () =>
  Array.from({ length: 10 }, (_, i) => [
    47 + (i < 5 ? -1 : 1) * [10, 7, 2.7, 7, 10][i % 5],
    7 + (i % 5) * 9,
  ]);
function separate(players) {
  for (let pass = 0; pass < 4; pass++)
    players.forEach((p, i) => {
      for (let j = 0; j < i; j++) {
        const q = players[j],
          dx = p[0] - q[0],
          dy = p[1] - q[1],
          d = Math.hypot(dx, dy);
        if (d < 5.3) {
          const push = (5.3 - d) / 2;
          for (let k = 0; k < 2; k++) {
            const r = push * (d ? (k ? dy : dx) / d : k);
            p[k] += r;
            q[k] -= r;
          }
        }
      }
      p[0] = clamp(p[0], 2, 92);
      p[1] = clamp(p[1], 3, 46);
    });
  return players;
}
// Estimate basketball spacing only. Never write generated positions back to event locations.
export function planMotion(game) {
  let previous = tip();
  for (const e of game.events) {
    const team = Math.max(0, e.offense),
      dir = e.right ? 1 : -1;
    const target = e.line.indexOf(e.actor);
    e.receiver = target >= 0 ? target : team * 5;
    const court = [
      [30, 25],
      [19, 6],
      [8, 42],
      [10, 16],
      [22, 38],
    ];
    const board = e.type === 'rebound';
    const hold = e.dead || e.type === 'opentip' || e.offense < 0;
    if (hold) {
      e.shape = e.left === 720 && e.q === 1 ? tip() : previous;
      const last = game.events[e.i - 1];
      if (last) {
        e.receiver = last.receiver;
        e.right = last.right;
      }
      continue;
    }
    const off = court.map(([x, y], j) => [e.right ? 94 - x : x, e.q % 2 ? 50 - y : y]);
    if (target >= 0 && Math.floor(target / 5) === team) {
      const xy = e.xy || (e.shot?.type === 'freethrow' ? [e.right ? 75 : 19, 25] : null);
      if (xy) off[target % 5] = xy.slice();
    }
    const dest = [];
    off.forEach((a, j) => {
      if ((board || (e.shot && !e.shot.made)) && j !== target % 5 && j > 1)
        a[0] = mix(a[0], rim(e)[0], 0.62);
      dest[j + team * 5] = a;
      dest[(e.segment?.frame.assign[j] ?? j) + (1 - team) * 5] = [
        a[0] + dir * (j === target % 5 ? 4 : 5),
        mix(a[1], 25, 0.21),
      ];
    });
    if (board && target >= 0) dest[target] = e.xy?.slice() || [rim(e)[0] - dir * 4, 23];
    // Short intervals permit local rotations, not full-court resets.
    const span = e.t - (game.events[e.i - 1]?.t || 0);
    if (span < 5)
      dest.forEach((p, i) => {
        const start = previous[i],
          distance = Math.hypot(p[0] - start[0], p[1] - start[1]);
        const limit = span * (i === target ? 22 : 13);
        if (distance > limit) dest[i] = between(start, p, limit / distance).slice(0, 2);
      });
    previous = e.shape = separate(dest);
  }
  game.at(0).e.shape = tip();
}
export function motion({ e, b, time, u }) {
  const from = e.shape,
    to = b.shape,
    span = b.t - e.t,
    dt = time - e.t,
    remain = b.t - time;
  const frozen = (b.dead && b.left === e.left) || e === b;
  const dir = b.right ? 1 : -1;
  const shot = b.shot;
  const height = shot?.shot_type || '';
  const dunk = /dunk/i.test(height),
    lay = /layup/i.test(height);
  const flight = shot
    ? Math.min(span * 0.72, dunk ? 0.3 : lay ? 0.56 : shot.three_point_shot ? 1.32 : 1)
    : 0;
  const ready = clamp(dt / Math.max(0.001, span - flight));
  const players = separate(
    from.map((a, i) => {
      const j = i % 5,
        off = Math.floor(i / 5) === b.offense;
      const f = i === b.receiver ? ready : u;
      const progress = ease(clamp(f + Math.sin(Math.PI * f) * 0.074 * Math.sin(i * 7)));
      const p = between(a, to[i], progress);
      if (!frozen) {
        const cut = Math.sin(f * Math.PI),
          lane = 6 + 9 * j;
        const transition = Math.abs(a[0] - to[i][0]) > 30;
        p[1] =
          mix(p[1], lane, transition ? cut * 0.7 : 0) +
          cut * (Math.sin(time * 0.89 + j) * 2.5 + (off ? -1 : 1) * 2);
        p[0] += cut * (j === 3 ? dir * 7 : Math.cos(time * 0.75 + i) * 3.5);
        // Screen near the handler, then roll toward the rim. Defenders trail the cut.
        if (j === 4 && span > 5 && b.receiver % 5 !== 4 && !transition) {
          const h = to[b.receiver],
            screen = Math.pow(Math.sin(Math.PI * clamp(f * 1.55)), 2) * 0.67;
          p[0] = mix(p[0], h[0] + dir * (off ? 3 : 7), screen);
          p[1] = mix(p[1], h[1] + 5, screen);
        }
      }
      return p;
    })
  );
  const owner = b.receiver,
    assist = e.line.indexOf(b.handler ?? b.assist?.id);
  const carrier =
    b.dead || b.type === 'rebound' || shot?.type === 'freethrow'
      ? owner
      : assist >= 0
        ? assist
        : b.offense >= 0
          ? b.offense * 5
          : owner;
  const hand = (j) => [
    players[j][0] + dir * 3,
    players[j][1] + 1.3,
    frozen ? 3 : 0.55 + 2.7 * Math.abs(Math.sin(time * 8)),
  ];
  const basket = rim(b);
  let ball,
    handler = -1,
    kind = 'held',
    path = [];
  if (e === b || (frozen && !e.shot)) {
    ball = e.shot ? rim(e) : hand(e.receiver ?? 0);
    kind = 'dead';
  } else if (shot && remain <= flight) {
    const v = clamp(1 - remain / flight);
    const launch = [to[owner][0] + dir * 1.25, to[owner][1], dunk ? 11 : lay ? 8 : 6.2];
    const end = basket.slice();
    if (!shot.made) end[0] -= dir * 0.75;
    const arc = (w) => {
      const p = between(launch, end, w);
      p[2] += 16.1 * flight * flight * w * (1 - w);
      return p;
    };
    ball = arc(v);
    kind = 'shot';
    path = Array.from({ length: 17 }, (_, i) => arc(i / 16));
  } else if (e.shot && dt < Math.min(0.95, (span - flight) * 0.75)) {
    const v = dt / Math.min(0.95, (span - flight) * 0.75);
    const start = rim(e),
      made = e.shot.made;
    const dest = hand(b.type === 'rebound' ? owner : carrier);
    if (!made) start[0] -= (e.right ? 1 : -1) * 0.75;
    ball = between(start, dest, made ? ease(clamp((v - 0.34) / 0.66)) : v);
    ball[2] = made
      ? mix(10, 1, clamp(v * 1.55)) + clamp((v - 0.65) / 0.35) * (dest[2] - 1)
      : ball[2] + 14 * v * (1 - v);
    kind = made ? 'dead' : 'rebound';
  } else if (e.type === 'turnover' && ready < 0.28) {
    ball = between(hand(e.receiver), hand(carrier), ready / 0.28);
    kind = 'loose';
  } else if (carrier !== owner && ready > 0.47 && ready < 0.86) {
    const v = (ready - 0.47) / 0.39,
      a = hand(carrier),
      d = hand(owner);
    const lob = b.tags.includes('alley') || Math.abs(d[0] - a[0]) > 32;
    const pass = (w) => {
      const p = between(a, d, w);
      p[2] = lob
        ? p[2] + 25 * w * (1 - w)
        : b.i % 3 === 0
          ? 0.45 + (p[2] - 0.45) * 2 * Math.abs(w - 0.5)
          : p[2] + 8 * w * (1 - w);
      return p;
    };
    ball = pass(v);
    path = Array.from({ length: 15 }, (_, i) => pass(i / 14));
    kind = 'pass';
  } else {
    handler = ready <= 0.47 ? carrier : owner;
    ball = hand(handler);
    kind = 'dribble';
    if (e.receiver != null && !e.shot && ready < 0.18)
      ball = between(
        [
          players[e.receiver][0] + (e.right ? 3 : -3),
          players[e.receiver][1] + 1.3,
          hand(e.receiver)[2],
        ],
        ball,
        ease(ready / 0.18)
      );
    if (shot && ready > 0.86)
      ball = between(
        ball,
        [to[owner][0] + dir * 1.25, to[owner][1], dunk ? 11 : lay ? 8 : 6.2],
        ease((ready - 0.86) / 0.14)
      );
  }
  return { players, ball, kind, handler, path };
}
