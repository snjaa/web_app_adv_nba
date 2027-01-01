import {
  Y,
  pi,
  ta,
  sin,
  cos,
  add,
  sub,
  mul,
  cross,
  len,
  unit,
  lerp,
  mix,
  clamp,
  ease,
} from './math.js';

import { hoop, flightTime, impact, shotPath, passPath, carom, bounce } from './physics.js';
import { planMotion } from '../movement.js';
const flat = (p) => [p[0], 0, p[2]];
const yaw = (f) => Math.atan2(f[0], f[2]);
function heading(a, b, u) {
  const a0 = yaw(a),
    delta = yaw(b) - a0,
    theta = a0 + Math.atan2(sin(delta), cos(delta)) * ease(u);
  return [sin(theta), 0, cos(theta)];
}
export function stature(p) {
  const h = Number(p.height);
  return (
    (h > 145
      ? h / 30.48
      : h > 55
        ? h / 12
        : { PG: 6.23, SG: 6.4, SF: 6.62, PF: 6.78, C: 6.96, G: 6.3, F: 6.65 }[
            p.primary_position || p.position
          ] || 6.55) / 6.25
  );
}
function coordinate(l) {
  if (
    l &&
    Number.isFinite(l.coord_x) &&
    Number.isFinite(l.coord_y) &&
    l.coord_x >= 0 &&
    l.coord_x <= 1128 &&
    l.coord_y >= 0 &&
    l.coord_y <= 600
  )
    return [l.coord_x / 12, 0, l.coord_y / 12 - 25];
}
function space(ps, pinned) {
  for (let pass = 0; pass < 12; pass++) {
    let adjusted = false;
    for (let i = 0; i < 10; i++) {
      const p = ps[i];
      for (let j = 0; j < i; j++) {
        const q = ps[j],
          x = p[0] - q[0],
          z = p[2] - q[2],
          d = Math.hypot(x, z);
        if (d >= 2.85 || (pinned[i] && pinned[j])) continue;
        adjusted ||= d < 2.83;
        const shift = (2.85 - d) / (pinned[i] || pinned[j] ? 1 : 2);
        const dx = d ? (x * shift) / d : shift,
          dz = d ? (z * shift) / d : 0;
        // At a boundary, slide the free player tangentially so clamping
        // cannot push them back through the ball handler.
        if (pinned[i] !== pinned[j]) {
          const free = pinned[i] ? q : p,
            fixed = pinned[i] ? p : q;
          const x = free[0] - fixed[0],
            z = free[2] - fixed[2];
          const nx = fixed[0] + (x * 2.85) / (d || 1),
            nz = fixed[2] + (z * 2.85) / (d || 1);
          if (nx < 1 || nx > 93) {
            free[0] = clamp(nx, 1, 93);
            free[2] =
              fixed[2] +
              (Math.sign(z) || 1) * Math.sqrt(Math.max(0, 2.85 ** 2 - (free[0] - fixed[0]) ** 2));
            continue;
          }
          if (nz < -24 || nz > 24) {
            free[2] = clamp(nz, -24, 24);
            free[0] =
              fixed[0] +
              (Math.sign(x) || 1) * Math.sqrt(Math.max(0, 2.85 ** 2 - (free[2] - fixed[2]) ** 2));
            continue;
          }
        }
        if (!pinned[i]) {
          p[0] += dx;
          p[2] += dz;
        }
        if (!pinned[j]) {
          q[0] -= dx;
          q[2] -= dz;
        }
      }
      if (!pinned[i]) {
        adjusted ||= p[0] < 1 || p[0] > 93 || Math.abs(p[2]) > 24;
        p[0] = clamp(p[0], 1, 93);
        p[2] = clamp(p[2], -24, 24);
      }
    }
    if (!adjusted) break;
  }
  return ps;
}
function anchor(e, prior) {
  if (e.possessionStart && prior) return prior;
  const pinned = Array(10).fill(false),
    dir = e.right ? 1 : -1,
    idx = e.line.indexOf(e.statistics.find((s) => s.type === 'fouldrawn')?.player?.id || e.actor);
  const track = [
    ...(Array.isArray(e.tracking?.players) ? e.tracking.players : []),
    ...(e.on_court?.away?.players || []),
    ...(e.on_court?.home?.players || []),
  ];
  const ps = e.line.map((id, i) => {
    const player = track.find((p) => (p.player?.id || p.id) === id);
    const actual = coordinate(player?.location || player);
    if (actual) {
      pinned[i] = true;
      return actual;
    }
    if (e.dead && prior) return prior.ps[i].slice();
    if (i === idx && e.shot?.type === 'freethrow') return [dir > 0 ? 75 : 19, 0, 0];
    if (i === idx && e.xy && e.i >= 0) {
      const p = [e.xy[0], 0, e.xy[1] - 25];
      pinned[i] = true;
      // An under-basket coordinate records the finish, not the player's center.
      if (e.shot) {
        const rim = flat(hoop(e)),
          offset = sub(p, rim);
        if (e.tags.includes('dunk')) {
          // The final stride brings the body within reach, even for side approaches.
          const approach = len(offset) > 0.5 ? unit(offset) : [-dir, 0, 0];
          return add(rim, mul(approach, 1.52));
        }
        if (len(offset) < 1.6) p[0] = rim[0] - dir * 1.6;
      }
      return p;
    }
    if (e.type === 'rebound' && prior) {
      if (i === idx) return [prior.rim[0] + (prior.rim[0] > 47 ? -3 : 3), 0, -2];
      return lerp(prior.ps[i], flat(prior.rim), 0.08);
    }
    return [e.shape[i][0], 0, e.shape[i][1] - 25];
  });
  space(ps, pinned);
  let owner = e.dead && prior ? prior.owner : idx >= 0 ? idx : (e.receiver ?? 0);
  if (e.segment && e.dead && prior && e.pos >= 0) {
    const group = Array.from({ length: 5 }, (_, i) => e.pos * 5 + i);
    owner = group.reduce((a, b) =>
      len(sub(ps[a], prior.ball)) < len(sub(ps[b], prior.ball)) ? a : b
    );
  }
  const rim = (e.type === 'rebound' || e.dead) && prior ? prior.rim : hoop(e);
  const team = e.offense < 0 ? 0 : e.offense;
  const facing = ps.map((p, i) => {
    if (e.dead && prior) return prior.facing[i];
    const goal = i === owner || Math.floor(i / 5) === team ? rim : ps[(i % 5) + team * 5];
    return unit(flat(sub(goal, p)));
  });
  const hand = add(ps[owner], mul(facing[owner], 1.22));
  hand[1] = e.type === 'rebound' ? 8.55 : 3.9;
  return { ps, pinned, facing, owner, rim, ball: e.shot ? impact(e) : hand };
}
export function reconstruction(g) {
  planMotion(g);
  const frames = new Map();
  let prev;
  for (const e of g.events[0].t === 0 ? g.events : [g.at(0).e, ...g.events]) {
    const a = anchor(e, prev);
    if (e.type === 'rebound' && g.events[e.i - 1]?.shot) {
      a.settled = Math.max(0, e.t - g.events[e.i - 1].t - 0.92);
      a.ball[1] = mix(8.55, 3.84, ease(a.settled / 0.4));
    }
    frames.set(e, a);
    prev = a;
  }
  let segment, first, next;
  return (s) => {
    if (first !== s.e || next !== s.b) {
      first = s.e;
      next = s.b;
      segment = plan(s.e, s.b, frames.get(first), frames.get(next), g);
    }
    return { ...segment(s.time), sample: segment.sample };
  };
}
// Cache a play's release point, passer, run lengths and timings. Sampling is seek-safe.
function plan(e, b, A, B, g) {
  const span = Math.max(0.001, b.t - e.t),
    owner = B.owner,
    dir = b.right ? 1 : -1;
  const team = Math.max(0, b.offense),
    shot = b !== e && b.shot;
  const board = b.type === 'rebound',
    ft = shot?.type === 'freethrow';
  const dunk = !!shot && b.tags.includes('dunk'),
    lay = !!shot && b.tags.includes('layup');
  const flight = shot ? Math.min(span * 0.71, flightTime(b, B.ps[owner])) : 0;
  const ready = span - flight,
    passer = e.line.indexOf(b.handler ?? b.assist?.id);
  const carrier =
    board || b.dead || ft || ready < 1
      ? owner
      : passer >= 0
        ? passer
        : e.pos === team && Math.floor(A.owner / 5) === team && !e.shot
          ? A.owner
          : team * 5;
  const fromShot = e.shot && b !== e;
  const collect = fromShot
    ? Math.min(ready * (board ? 1 : 0.72), board ? Math.min(0.92, span) : e.shot.made ? 1.16 : 0.84)
    : Math.min(ready * 0.6, Math.max(0.25, len(sub(A.ball, A.ps[carrier])) / 39));
  // A long delay between the miss and the whistle is not extra time in the air.
  const reboundAt = board && fromShot ? collect : ready;
  const alley = b.pass === 'Alley-oop' || b.tags.includes('alley');
  const gap = len(sub(B.ps[owner], B.ps[carrier]));
  const kind =
    { Bounce: 'bounce', Lob: 'lob', Direct: 'chest' }[b.pass] ||
    (alley
      ? 'alley'
      : gap > 31
        ? 'lob'
        : b.i % 4 === 0
          ? 'bounce'
          : b.i % 4 === 1
            ? 'overhead'
            : 'chest');
  const receive = ready - Math.min(alley ? 0.08 : shot ? 0.51 : 0.37, (ready - collect) * 0.35);
  const duration =
    owner === carrier
      ? 0
      : Math.min((receive - collect) * 0.77, clamp(gap / 47, 0.33, 0.87) + (alley ? 0.42 : 0));
  const send = receive - duration;
  const end = shot ? add(B.ps[owner], mul(B.facing[owner], dunk ? 1.47 : 1.05)) : null;
  const roster = e.line.map((id) => g.people.get(id));
  const heights = roster.map(stature);
  if (shot) {
    if (dunk) {
      end[0] = B.rim[0] - B.facing[owner][0] * 0.21;
      end[2] = -B.facing[owner][2] * 0.21;
    }
    end[1] = dunk ? 10.82 : (ft ? 7.1 : lay ? 8.48 : 8.05) * heights[owner];
  }
  const travel = B.ps.map((p, i) => len(sub(p, A.ps[i])));
  const locked = B.ps.map((_, i) => B.pinned[i] || i === owner);
  function poses(t) {
    if (t <= 0) return A.ps;
    if (t >= span) return B.ps;
    const ps = A.ps.map((a, i) => {
      const goal = B.ps[i],
        j = i % 5,
        off = Math.floor(i / 5) === team;
      const u = clamp(t / (i === owner ? reboundAt : span)),
        wave = sin(pi * u) ** 2;
      const p = lerp(a, goal, ease(u));
      if (b.dead || !wave || travel[i] < 0.1) return p;
      if (!off && shot && !ft && span > 2 && !B.pinned[i]) {
        const frame = b.segment?.frame;
        const matchup = frame ? frame.assign[owner % 5] === j : j === owner % 5;
        const help =
          wave *
          (matchup ? 0.63 : frame?.double && j === (frame.assign[owner % 5] + 1) % 5 ? 0.7 : 0.18);
        const goal = B.ps[owner],
          guard = lerp(goal, flat(B.rim), 0.15);
        p[0] = mix(p[0], guard[0], help);
        p[2] = mix(p[2], guard[2], help);
      }
      if (travel[i] > 29) p[2] = mix(p[2], -18 + 9 * j, wave * 0.56);
      else if (span > 3 && i !== owner) {
        p[2] += wave * (j % 2 ? 1 : -1) * 2.2;
        p[0] += wave * dir * (j === 3 ? 6 : -1.35);
        if (j === 4 && owner % 5 !== 4 && span > 5) {
          const screen = sin(pi * clamp(u * 1.65)) ** 2 * 0.73;
          p[0] = mix(p[0], B.ps[owner][0] + dir * (off ? 2.9 : 6), screen);
          p[2] = mix(p[2], B.ps[owner][2] + 3.2, screen);
          p[0] += dir * (b.i % 2 ? 5 : -5) * sin(pi * clamp((u - 0.55) / 0.45)) ** 2;
        }
      }
      return p;
    });
    return space(ps, locked);
  }
  const hand = (p, goal, y) => add(add(p, mul(unit(flat(sub(goal, p))), 1.56)), [0, y, 0]);
  const release = hand(
    poses(send)[carrier],
    B.ps[owner],
    kind === 'overhead' || alley ? 6.6 : 4.35
  );
  const catchAt = hand(poses(receive)[owner], release, alley ? 8.4 : 4.45);
  const start = hand(poses(collect)[carrier], B.rim, board ? 8.55 : 3.82);
  const caught = board ? [B.ball[0], 8.55, B.ball[2]] : null;
  const block = e.line.indexOf(b.statistics.find((x) => x.type === 'block')?.player?.id);
  const steal = e.line.indexOf(b.statistics.find((x) => x.type === 'steal')?.player?.id);
  const strides = travel.map((d) => Math.max(1, Math.round(d / 6.2)));
  const afterBoard = e.type === 'rebound' || (e.possessionStart && A.settled != null);
  const jumpFinish = !!e.shot && e.tags.includes('dunk');
  const dribbleRate = travel.map((d) => 1.53 + clamp(d / span / 20) * 0.78);
  function frame(time) {
    const t = time - e.t,
      ps = poses(t),
      last = poses(Math.max(0, t - 0.04)),
      ahead = poses(Math.min(span, t + 0.04));
    const handler = t < send && duration ? carrier : owner;
    const shooting = t - ready,
      remaining = span - t;
    const players = ps.map((p, i) => {
      const velocity = mul(sub(ahead[i], last[i]), 12.5),
        speed = len(velocity),
        pace = clamp(speed / 13);
      const def = Math.floor(i / 5) !== team && !b.dead;
      const v = ease(t / (i === owner ? reboundAt : span)),
        step = v * strides[i] * ta;
      const direction = heading(A.facing[i], B.facing[i], v);
      const turn = pace * (def ? 0.43 : 0.84) * ease((i === owner ? ready - t : remaining) / 0.48);
      let forward = heading(direction, velocity, turn);
      const actor = i === owner,
        shooter = actor && shot;
      const passer = i === carrier && duration;
      const pass = passer ? ease((t - send + 0.36) / 0.33) * ease((send + 0.38 - t) / 0.33) : 0;
      if (pass) forward = heading(forward, sub(catchAt, p), pass);
      const receivePose =
        actor && duration
          ? ease((t - receive + 0.31) / 0.31) * ease((receive + 0.32 - t) / 0.32)
          : 0;
      const contest = i === block || (def && shot && len(sub(p, B.ps[owner])) < 5.9);
      const rise =
        shooter || contest ? ease((shooting + 0.24) / 0.29) * ease((0.49 - shooting) / 0.36) : 0;
      const follow =
        shooter || contest ? ease((shooting + 0.53) / 0.51) * ease((0.73 - shooting) / 0.48) : 0;
      const jump =
        actor && board ? ease((t - reboundAt + 0.41) / 0.38) * ease(1 - (t - reboundAt) / 0.4) : 0;
      const landing = i === A.owner && afterBoard ? ease(1 - (t + (A.settled || 0)) / 0.4) : 0;
      const hang = i === A.owner && jumpFinish ? ease(1 - t / 0.37) : 0;
      const dunkHeight = 10.62 - 7.27 * heights[i];
      const air =
        dunkHeight * hang +
        rise * (shooter ? (ft ? 0.08 : dunk ? dunkHeight : lay ? 1.53 : 1.04) : 1.3) +
        1.46 * (jump + landing);
      const dip = shooter
        ? 0.44 *
          (sin(pi * clamp((shooting + 0.6) / 0.42)) ** 2 +
            0.53 * sin(pi * clamp((shooting - 0.29) / 0.36)) ** 2)
        : 0;
      const reaction = sin(pi * clamp((t - 0.08) / Math.min(1.05, span))) ** 2;
      const scorer = i === A.owner;
      const stopped = e.statistics.some((v) => v.type === 'block' && v.player?.id === e.line[i]);
      const celebrate =
        e.points && scorer
          ? reaction
          : g.arena && (stopped || (e.points && Math.floor(i / 5) === e.k))
            ? reaction * 0.65
            : 0;
      const periodEnd = g.arena && b.type === 'endperiod';
      const winning = periodEnd && b.q >= 4 && b.diff && b.diff > 0 === i < 5;
      const reactionEnd = periodEnd ? ease(1 - remaining / 0.65) : 0;
      const reach = Math.max(
        hang,
        follow,
        jump,
        landing,
        celebrate * 0.82,
        winning ? reactionEnd : 0
      );
      // Feet move opposite the pelvis during stance. Lock the planted foot in world space.
      const feet = [-1, 1].map((sign) => {
        const angle = step + (sign < 0 ? pi : 0),
          cycle = Math.atan2(sin(angle), cos(angle));
        const relative = cycle / pi;
        const offset =
          Math.abs(relative) <= 0.5
            ? sin(angle) * 1.54
            : Math.sign(relative) * (1 - Math.abs(relative)) * 3.08;
        return mul(unit(velocity), offset * clamp(speed / 5));
      });
      return {
        p,
        forward,
        step,
        pace,
        feet,
        air,
        def,
        pass,
        receive: receivePose,
        dip:
          dip +
          (winning ? 0 : reactionEnd * 0.12) +
          (g.arena && e.shot && !e.shot.made && scorer ? reaction * 0.15 : 0),
        reach,
        steal: i === steal ? ease(1 - remaining / 0.4) : 0,
        shoot: !!shooter,
        height: heights[i],
        appearance: roster[i].appearance,
        wrist: ease(shooting / 0.16) * follow,
      };
    });
    let ball,
      path = [],
      type = 'held',
      held = handler;
    if (b === e || b.possessionStart) {
      ball = A.ball;
      held = e.shot ? -1 : A.owner;
    } else if (shot && t >= ready) {
      type = 'shot';
      held = -1;
      ball = shotPath(b, end, flight, shooting);
      for (let j = 0; j <= 22; j++) path.push(shotPath(b, end, flight, (shooting * j) / 22));
    } else if (ft && !fromShot) {
      ball = lerp(A.ball, end, ease(t / ready));
      held = owner;
    } else if (t < collect) {
      held = -1;
      if (fromShot) {
        ball = carom(e, board ? caught : start, collect, t);
        type = e.shot.made ? 'inbound' : 'rebound';
      } else {
        ball = lerp(A.ball, start, ease(t / collect));
        if (A.owner === carrier) held = carrier;
      }
    } else if (board && fromShot) {
      ball = lerp(caught, [caught[0], 3.84, caught[2]], ease((t - collect) / 0.4));
    } else if (duration && t >= send && t < receive) {
      type = kind;
      held = -1;
      ball = passPath(release, catchAt, duration, t - send, kind);
      path = [release, catchAt];
    } else {
      const i = handler,
        p = players[i],
        f = p.forward,
        r = cross(Y, f);
      const begin = duration && t >= receive ? receive : collect,
        finish = duration && i === carrier ? send : ready;
      const a = begin === receive && duration ? catchAt : start,
        d = finish === send && duration ? release : end || B.ball;
      const phase = (t - begin) * dribbleRate[i];
      const side = Math.tanh(cos((phase * pi) / 2) * 4);
      const position = add(add(ps[i], mul(f, 1.08)), mul(r, side * 1.42));
      position[1] = bounce(phase);
      const blend = ease((t - begin) / 0.29),
        gather = ease(1 - (finish - t) / (shot ? 0.51 : 0.32));
      type = 'dribble';
      ball = lerp(lerp(a, position, blend), d, gather);
      if (ft || b.dead || finish - begin < 0.47) {
        ball = lerp(a, d, ease((t - begin) / Math.max(0.001, finish - begin)));
        type = 'held';
      }
    }
    return {
      players,
      ball,
      type,
      path,
      held,
      handler,
      dir,
      hoop: B.rim,
      impact: e.shot ? t : -1,
      good: !!e.shot?.made,
      side: e.right ? -1 : 1,
      time,
      shooting: !!shot && shooting > -0.75,
      focus: e.line.indexOf(b.actor),
    };
  }
  frame.sample = (t) => poses(t - e.t);
  return frame;
}
