// World coordinates in feet. A single clock drives the ball, score and every camera.
import { clamp } from './model.js';
export const unit = (x) => clamp(x, 0, 1);
const ramp = (x) => unit(x) ** 2 * (3 - 2 * unit(x));
const mix = (a, b, t) => a.map((x, i) => x * (1 - t) + b[i] * t);
export function timeline(f, ms) {
  const length = f.duration - 900 * f.ft.length;
  const u = unit(ms / length),
    free = Math.max(0, ms - length) / 900;
  const ft = Math.min(f.ft.length, Math.floor(free + 0.13));
  const points = (u >= 0.87 ? f.points || 0 : 0) + f.ft.slice(0, ft).filter(Boolean).length;
  return {
    u,
    free,
    points,
    score: f.before.map((n, i) => n + (i === f.a ? points : 0)),
    clock: Math.ceil(f.start - u * f.elapsed),
    shot: Math.ceil(f.shot - u * f.elapsed),
  };
}
const set = [
  [34, 25],
  [19, 5],
  [18, 45],
  [10, 32],
  [9, 17],
];
const zone = [
  [22, 16],
  [22, 34],
  [10, 12],
  [9, 38],
  [10, 25],
];
function separate(p) {
  for (let k = 0; k < 9; k++) {
    let moved = false;
    for (let i = 0; i < 10; i++)
      for (let j = i + 1; j < 10; j++) {
        const a = p[i],
          b = p[j],
          dx = a[0] - b[0] || 0.01,
          dy = a[1] - b[1],
          d = Math.hypot(dx, dy);
        if (d < 3.25) {
          moved = true;
          const scale = ((3.26 - d) * 0.5) / d;
          a[0] += dx * scale;
          a[1] += dy * scale;
          b[0] -= dx * scale;
          b[1] -= dy * scale;
        }
      }
    if (!moved) break;
    for (const a of p) {
      a[0] = clamp(a[0], 1, 93);
      a[1] = clamp(a[1], 1, 49);
    }
  }
  return p;
}
function plan(f, u) {
  const p = [],
    side = f.a;
  const place = (x, y) => [side ? x : 94 - x, y];
  const shooting = f.on[side].indexOf(f.shooter),
    lead = f.on[side].indexOf(f.handler);
  for (let i = 0; i < 5; i++) {
    let [x, y] = set[i];
    if (f.off === 1 && i >= 3) {
      x = 6;
      y = i === 3 ? 47 : 3;
    }
    if (f.off === 4 && i !== shooting) y = y < 25 ? 5 : 45;
    if (f.off === 3 && i === 4) {
      x = 24 - 15 * ramp((u - 0.46) / 0.32);
      y = 22;
    }
    const swing = Math.sin(u * Math.PI * 2 + i * 2 + f.seq);
    let point = place(x + 2 * swing, y + 3 * Math.cos(i + u * 4 + f.seq));
    if (i === lead) point = mix(place(34, 23), place(28, 25 + 8 * swing), ramp(u * 2));
    if (f.off === 7 && i !== lead) point[1] += Math.sin(u * 7 + i) * 4;
    if (f.off === 8 && i === shooting) point = place(12, 21);
    if (i === shooting && f.make != null)
      point = mix(point, f.spot, ramp((u - (lead === i ? 0.34 : 0.23)) / 0.4));

    if (f.board && f.board[0] === side && f.board[1] === f.on[side][i])
      point = mix(point, place(8, 22), ramp((u - 0.6) / 0.36));
    p[side * 5 + i] = point;
  }
  for (let i = 0; i < 5; i++) {
    const j = f.assign[i],
      opp = p[side * 5 + i],
      paint = place(5, 25);
    let mark = mix(opp, paint, f.def === 6 ? 0.45 : f.def === 7 ? 0.08 : 0.22);
    if ([1, 2].includes(f.def)) mark = mix(place(...zone[j]), opp, f.def === 1 ? 0.28 : 0.5);
    if (f.def === 8 && i === lead) mark = mix(opp, paint, 0.42);
    if (f.def === 5 && f.off === 3 && [4, lead].includes(i))
      mark = mix(
        mark,
        p[side * 5 + (i === 4 ? lead : 4)],
        ramp((u - 0.28) / 0.2) * (1 - ramp((u - 0.5) / 0.17))
      );
    if (i === shooting) mark = mix(opp, paint, 0.14);
    if ((f.double || f.def === 9) && i === ((f.double ? shooting : lead) + 1) % 5)
      mark = mix(mark, p[side * 5 + (f.double ? shooting : lead)], 0.86);
    if (f.board && f.board[0] !== side && f.board[1] === f.on[1 - side][j])
      mark = mix(mark, place(8, 28), ramp((u - 0.6) / 0.36));
    p[(1 - side) * 5 + j] = mark;
  }
  return separate(p);
}
function finishPositions(f) {
  const row = plan(f, 1);
  if (f.ft.length) return stripe(f);
  return row;
}
const starts = Array.from({ length: 10 }, (_, i) => [
  47 + (i < 5 ? -1 : 1) * [19, 9, 8, 14, 1.6][i % 5],
  [25, 10, 40, 33, 25][i % 5],
]);
const index = (f, s, i) => s * 5 + f.on[s].indexOf(i);
function stripe(f) {
  const p = Array(10);
  const i = index(f, f.a, f.shooter);
  p[i] = [f.a ? 19 : 75, 25];
  const lane = [
    [8, 18],
    [8, 32],
    [11, 18],
    [11, 32],
    [14, 18],
    [14, 32],
    [28, 12],
    [28, 38],
    [32, 25],
  ];
  for (let j = 0; j < 10; j++)
    if (j !== i) {
      const [x, y] = lane[j > i ? j - 1 : j];
      p[j] = [f.a ? x : 94 - x, y];
    }
  return p;
}
// Sample a deterministic path at fixed intervals in possession time. Reusing
// the same samples makes seeking and switching view independent of frame rate.
// The full game retains its frames for replay. Keep samples only for the
// active court, recent plays and instant review. Seeking rebuilds the rest.
const tracks = new Map();
const steps = 80;
function movement(f, prev, u) {
  let track = tracks.get(f);
  if (!track || track.prev !== prev) {
    const start = prev && !f.first ? finishPositions(prev) : starts;
    track = { prev, start, samples: [start], end: plan(f, 1) };
    if (tracks.size >= 4 && !track) tracks.delete(tracks.keys().next().value);
    tracks.set(f, track);
  }
  function sample(i) {
    if (track.samples[i]) return track.samples[i];
    const t = i / steps;
    const target = i === steps ? track.end : plan(f, t);
    const row = target.map((v, j) => {
      const team = Number(j >= 5),
        slot = j % 5,
        id = f.on[team][slot];
      const tired = 1 - (f.startEnergy || f.energy)[team][id] / 100;
      const duration = (f.off === 5 ? 0.37 : 0.49) + tired * 0.075;
      const a = track.start[j];
      const k = ramp((t - (f.first ? 0.12 : 0) - tired * 0.019) / duration);
      const point = mix(a, v, k);
      // Adjacent transition lanes bend around each other at midcourt.
      point[1] += Math.sin(Math.PI * k) * (team ? 1 : -1) * (slot % 2 ? 2.2 : 3.9);
      return point;
    });
    if (f.def === 4 || f.def === 9) {
      const lead = f.on[f.a].indexOf(f.handler);
      const guard = (1 - f.a) * 5 + f.assign[lead];
      row[guard] = mix(
        row[guard],
        row[f.a * 5 + lead],
        0.84 * ramp(t * 9) * (1 - ramp((t - 0.39) * 5))
      );
    }
    return (track.samples[i] = separate(row));
  }
  const x = unit(u) * steps,
    i = Math.min(steps - 1, Math.floor(x)),
    a = sample(i),
    b = sample(i + 1);
  const current = separate(a.map((pt, j) => mix(pt, b[j], x - i)));
  const velocity = b.map((pt, j) =>
    pt.map((v, k) => ((v - a[j][k]) * steps) / Math.max(f.elapsed, 1))
  );
  return { ...track, current, velocity };
}
function arc(a, b, u, h) {
  const p = mix(a, b, unit(u));
  // z = z0 + vz × t − g × t²/2. Choose flight time for the desired
  // midpoint height, then map it onto the synchronized broadcast clock.
  const gravity = 32.174,
    duration = Math.sqrt((8 * h) / gravity);
  if (duration > 0) {
    const t = duration * unit(u),
      vz = (b[2] - a[2]) / duration + (gravity * duration) / 2;
    p[2] = a[2] + vz * t - (gravity * t * t) / 2;
  }
  return p;
}
function endBall(f, p) {
  if (f.board) return [...p[index(f, ...f.board)], 6];
  if (f.steal != null) return [...p[index(f, 1 - f.a, f.steal)], 4];
  if (f.make || f.ft.length) return [f.a ? 5.25 : 88.75, 25, 2];
  return [...p[index(f, f.a, f.handler)], 3];
}
function bounce(hand, receive, t) {
  const floor = mix(hand, receive, 0.56);
  floor[2] = 0.48;
  return t < 0.56 ? arc(hand, floor, t / 0.56, 0.68) : arc(floor, receive, (t - 0.56) / 0.44, 0.95);
}
export function scene(f, prev, ms) {
  const { u, free } = timeline(f, ms),
    s = f.a,
    dir = s ? -1 : 1;
  const { start, current: p, end: formation, velocity } = movement(f, prev, u);
  const shooter = index(f, s, f.shooter),
    handler = index(f, s, f.handler),
    marker = index(f, 1 - s, f.defender);
  const base = prev && !f.first ? endBall(prev, start) : [47, 25, 7];
  const hand = [
    p[handler][0] + dir,
    p[handler][1] + 0.9,
    0.48 + 3.05 * Math.abs(Math.sin(ms * 0.009)),
  ];
  const origin = u > 0.68 ? movement(f, prev, 0.68).current[shooter] : p[shooter];
  const release = [origin[0] + dir * 0.4, origin[1], f.kind === 'Dunk' ? 10.7 : 8.8];
  const rim = [s ? 5.25 : 88.75, 25, 10];
  let ball = hand,
    owner = handler;
  const shot = f.make != null;
  const endpoint = endBall(f, p);
  let net = 0;
  const carom = (target, to, t, made) => {
    if (made) {
      net = Math.sin(Math.PI * unit(t * 1.5));
      return arc(target, to, t, 0);
    }
    if (f.block) return arc(target, to, t, 1.35);
    const edge = [rim[0] - dir * 0.76, 25.18, 10.45];
    return t < 0.26 ? arc(target, edge, t / 0.26, 0.52) : arc(edge, to, (t - 0.26) / 0.74, 1.62);
  };
  if (f.first && u < 0.16) ball = arc(base, [47, 25, 9], u / 0.16, 3);
  else if (u < 0.28)
    ball = arc(
      f.first ? [47, 25, 9] : base,
      hand,
      (u - (f.first ? 0.16 : 0)) / (f.first ? 0.12 : 0.28),
      2.5
    );
  else if (!shot && u > 0.68) {
    ball = arc(hand, endpoint, (u - 0.68) / 0.32, 1);
    if (f.steal != null && u > 0.9) owner = index(f, 1 - s, f.steal);
  } else if (shot && u > 0.4) {
    if (u > 0.56) owner = shooter;
    const receive = [p[shooter][0], p[shooter][1], f.pass === 'Alley-oop' ? 8 : 4.8];
    if (u < 0.61 && handler !== shooter) {
      const t = (u - 0.4) / 0.21;
      ball =
        f.pass === 'Bounce'
          ? bounce(hand, receive, t)
          : arc(hand, receive, t, f.pass === 'Lob' ? 5 : 1.8);
      owner = -1;
      ball[2] = Math.max(0.45, ball[2]);
    } else if (u < 0.68)
      ball = mix(handler === shooter ? hand : receive, release, ramp((u - 0.61) / 0.07));
    else {
      owner = -1;
      const target = f.block
        ? [p[marker][0], p[marker][1], 9.9]
        : [rim[0], f.make ? 25 : 25.76, 10];
      const hit = f.block ? 0.755 : 0.87;
      const bank = !f.block && (f.kind === 'Layup' || (f.kind === 'Paint' && f.seq % 2 === 0));
      const glass = [rim[0] + dir * 0.83, 25.36, 11.28];
      const t = (u - 0.68) / (hit - 0.68);
      ball =
        u >= hit
          ? carom(target, endpoint, (u - hit) / (1 - hit), f.make)
          : bank
            ? t < 0.8
              ? arc(release, glass, t / 0.8, 1.9)
              : arc(glass, target, (t - 0.8) / 0.2, 0.12)
            : arc(
                release,
                target,
                t,
                f.kind === 'Dunk' || f.block ? 0.3 : f.kind === 'Three' ? 6 : 3.5
              );
      if (f.board && !f.ft.length && u > 0.984) owner = index(f, ...f.board);
    }
  }
  if (f.ft.length && free > 0) {
    const lineup = stripe(f),
      t = free % 1;
    for (let i = 0; i < 10; i++) p[i] = mix(p[i], lineup[i], ramp(free * 3.3));
    owner = t < 0.32 ? shooter : -1;
    net = 0;
    separate(p);
    const from = [...p[shooter], 7];
    const last = Math.floor(free) + 1 >= f.ft.length;
    const receive = last ? endBall(f, lineup) : [rim[0], 25, 3];
    const target = [rim[0], 25 + (f.ft[Math.floor(free)] ? 0 : 0.75), 10];
    ball =
      free >= f.ft.length
        ? receive
        : t < 0.32
          ? arc(free < 1 ? endpoint : [rim[0], 25, 3], from, t / 0.32, 2)
          : t < 0.87
            ? arc(from, target, (t - 0.32) / 0.55, 5)
            : carom(target, receive, (t - 0.87) / 0.13, f.ft[Math.floor(free)]);
  }
  const figures = p.map(([x, y], i) => {
    const team = i < 5 ? 0 : 1,
      slot = i % 5,
      id = f.on[team][slot];
    const [vx, vy] = free ? [0, 0] : velocity[i],
      running = unit(Math.hypot(vx, vy) / 16);
    const lift = (t, w) => Math.sin(Math.PI * unit((u - t) / w));
    const jump = free
      ? 0
      : f.first && slot === 4 && u < 0.24
        ? lift(0, 0.24) * 2.55
        : shot && i === shooter
          ? lift(0.59, 0.2) * (f.kind === 'Dunk' ? 3 : 1.85)
          : shot && i === marker
            ? lift(0.625, 0.22) * 1.85
            : f.board && index(f, ...f.board) === i
              ? lift(0.83, 0.17) * 1.25
              : 0;
    const defending = team !== s;
    const arm = jump > 0 ? 1 : owner === i ? 0.48 : defending ? 0.6 : 0.18;
    const assignment = defending ? f.on[s][f.assign.indexOf(slot)] : f.on[1 - s][f.assign[slot]];
    const action = free
      ? i === shooter
        ? 'Free throw'
        : 'Box out'
      : f.first && slot === 4 && u < 0.24
        ? 'Tip'
        : f.board && index(f, ...f.board) === i && u > 0.84
          ? 'Rebound'
          : f.steal === id && defending && u > 0.68
            ? 'Steal'
            : shot && i === marker && f.block && jump
              ? 'Block'
              : i === shooter && jump
                ? f.kind
                : shot && handler !== shooter && u > 0.4 && u < 0.61 && i === handler
                  ? 'Pass'
                  : shot && handler !== shooter && u > 0.5 && u < 0.65 && i === shooter
                    ? 'Receive'
                    : !defending && f.off === 3 && slot === 4 && u < 0.55
                      ? 'Screen'
                      : jump > 0
                        ? defending
                          ? 'Contest'
                          : 'Shoot'
                        : owner === i
                          ? 'Dribble'
                          : defending
                            ? running > 0.2
                              ? 'Slide'
                              : 'Guard'
                            : running > 0.4
                              ? running > 0.86
                                ? 'Sprint'
                                : 'Run'
                              : running < 0.12
                                ? 'Walk'
                                : 'Cut';
    const yaw = Math.atan2((owner === i ? 25 : ball[1]) - y, (owner === i ? rim[0] : ball[0]) - x);
    return {
      x,
      y,
      z: jump,
      id,
      team,
      slot,
      assignment,
      action,
      vx,
      vy,
      energy: f.energy[team][id],
      hasBall: owner === i,
      defending,
      yaw,
      arm,
      stride: Math.sin(ms * 0.013 + i) * (0.17 + 0.9 * running),
      path: [start[i], formation[i]],
    };
  });
  return { figures, ball, owner, shooter, marker, net };
}
