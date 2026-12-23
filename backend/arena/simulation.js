import { clamp, analyze, offenses, defenses } from '../../frontend/pages/arena/model.js';
import { check } from './store.js';

// All randomness is consumed here or in room setup, never on the clients.
export function roll(r) {
  let a = (r.seed = (r.seed + 0x6d2b79f5) >>> 0);
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}
const logistic = (x) => 1 / (1 + Math.exp(-x));
function weighted(r, ids, weight) {
  const weights = ids.map((i) => Math.max(0.01, weight(i)));
  let n = roll(r) * weights.reduce((a, b) => a + b);
  return ids.find((_, i) => (n -= weights[i]) < 0) ?? ids.at(-1);
}
export function prepare(r) {
  r.q = 1;
  r.remaining = r.settings.minutes * 60;
  r.shot = 24;
  r.score = [0, 0];
  for (const t of r.teams) {
    t.on = [0, 1, 2, 3, 4];
    t.fouls = 0;
    t.timeouts = 4;
    t.energy = t.roster.map(() => 100);
    t.box = t.roster.map(() => ({
      pts: 0,
      reb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      to: 0,
      pf: 0,
      fg: 0,
      fga: 0,
      three: 0,
      tpa: 0,
      ft: 0,
      fta: 0,
      off: 0,
      sec: 0,
      pm: 0,
    }));
    t.tactics = {
      offense: t.kit.offense,
      defense: t.kit.defense,
      tempo: 0,
      intensity: 0,
      handler: -1,
      scorer: -1,
      clutch: -1,
      target: -1,
      intentional: false,
      auto: true,
      assign: [0, 1, 2, 3, 4],
    };
    t.analysis = analyze(t.roster);
  }
  const quality = (t) => t.analysis.overall + t.analysis.chemistry * 0.13;
  r.odds = Math.round(100 * logistic((quality(r.teams[0]) - quality(r.teams[1])) / 12));
  r.tip = r.attack = Number(
    roll(r) > logistic((r.teams[0].roster[4].block - r.teams[1].roster[4].block) / 80)
  );
}
export function coach(r, i, m) {
  const t = r.teams[i],
    p = t.tactics,
    k = m.key,
    v = m.value;
  if (m.action === 'timeout') {
    check(t.timeouts > 0 && r.pause == null, 'No timeout available.');
    r.pause = i;
    return;
  }
  if (m.action === 'sub') {
    check(
      t.on.includes(m.out) &&
        Number.isInteger(m.in) &&
        t.roster[m.in] &&
        !t.on.includes(m.in) &&
        t.box[m.in].pf < 6,
      'Select a bench player.'
    );
    t.pending = [m.out, m.in];
    return;
  }
  check(m.action === 'coach' && typeof k === 'string', 'Unknown instruction.');
  if (k === 'assign') {
    check([0, 1, 2, 3, 4].includes(m.slot) && p.assign.includes(v));
    const a = p.assign,
      j = a.indexOf(v);
    [a[j], a[m.slot]] = [a[m.slot], a[j]];
    return;
  }
  const options = {
    offense: offenses,
    defense: defenses,
    tempo: [-1, 0, 1],
    intensity: [-1, 0, 1],
    intentional: [true, false],
    auto: [true, false],
    scorer: [-1, ...t.on],
    clutch: [-1, ...t.on],
    handler: [-1, ...t.on],
    target: [-1, ...r.teams[1 - i].on],
  };
  check(Object.hasOwn(options, k) && options[k].includes(v));
  p[k] = v;
}
function rotate(t) {
  const bench = t.roster.map((_, i) => i).filter((i) => !t.on.includes(i) && t.box[i].pf < 6);
  const worst =
    t.on.find((i) => t.box[i].pf >= 6) ??
    t.on.reduce((a, b) => (t.energy[a] < t.energy[b] ? a : b));
  const best = bench.sort((a, b) => t.energy[b] - t.energy[a])[0];
  let change = t.pending;
  if (
    best != null &&
    (t.box[worst].pf >= 6 ||
      (!change && t.tactics.auto && t.energy[worst] < 63 && t.energy[best] > t.energy[worst] + 13))
  )
    change = [worst, best];
  if (change) t.on[t.on.indexOf(change[0])] = change[1];
  delete t.pending;
  return change;
}
export function nextQuarter(r) {
  r.q++;
  r.remaining = (r.q > 4 ? r.settings.overtime : r.settings.minutes) * 60;
  r.shot = 24;
  r.attack = r.q > 4 ? Number(roll(r) < 0.5) : r.q === 4 ? r.tip : 1 - r.tip;
  for (const t of r.teams) {
    t.fouls = 0;
    t.energy = t.energy.map((e) => clamp(e + (r.q === 3 ? 20 : 8)));
    if (r.q > 4) t.timeouts = 2;
  }
}
export function possession(r, now) {
  const rand = () => roll(r),
    coin = (p) => rand() < p;
  const a = r.attack,
    b = 1 - a,
    A = r.teams[a],
    B = r.teams[b];
  const subs = r.teams.map(rotate);
  const f = {
    seq: ++r.seq,
    q: r.q,
    start: r.remaining,
    shot: r.shot,
    a,
    before: [...r.score],
    startEnergy: r.teams.map((t) => t.energy.map(Math.round)),
    startFouls: r.teams.map((t) => t.fouls),
    on: r.teams.map((t) => [...t.on]),
    subs,
    events: [],
    t0: now,
    first: !r.frame || r.frame.q !== r.q,
  };
  const add = (s, i, k, n = 1) => {
    r.teams[s].box[i][k] += n;
    f.events.push([s, i, k, n]);
  };
  const o = A.tactics,
    d = B.tactics;
  const off = offenses.indexOf(o.offense),
    def = defenses.indexOf(d.defense);
  f.off = off;
  f.def = def;
  f.assign = [...d.assign];
  const press = def === 4 || def === 9,
    fast = off === 5,
    slow = off === 6;
  const late = r.q >= 4 && r.remaining < 40;
  const intentional = d.intentional && B.fouls < 12;
  const handler = (f.handler = A.on.includes(o.handler)
    ? o.handler
    : weighted(r, A.on, (i) => A.roster[i].handle ** 4));
  const star = late && A.on.includes(o.clutch) ? o.clutch : o.scorer;
  const who = (f.shooter = weighted(r, A.on, (i) => {
    const p = A.roster[i];
    return (
      (p.usage + 10) ** 2 *
      (i === star ? (late ? 6 : 3) : 1) *
      (off === 9
        ? 1 + A.box[i].pts / 6
        : off === 8
          ? p.paint / 50
          : off === 1
            ? p.three / 55
            : off === 4 && i === handler
              ? 2
              : 1)
    );
  }));
  const shooter = A.roster[who],
    guard = A.roster[handler],
    slot = A.on.indexOf(who);
  const marker = (f.defender = B.on[d.assign[slot]]),
    defender = B.roster[marker];
  const doubled =
    def === 3 &&
    (B.tactics.target === who ||
      (!A.on.includes(d.target) && who === (A.on.includes(star) ? star : handler)));
  f.double = doubled;
  const quality = analyze(A.on.map((i) => A.roster[i])),
    energy = A.energy[who];
  const pressure =
    d.intensity * 0.04 +
    (press ? 0.09 : 0) +
    (doubled ? 0.14 : 0) -
    (100 - B.energy[marker]) * 0.0006;
  const thief = weighted(r, B.on, (i) => B.roster[i].steal ** 2 * (0.6 + B.energy[i] * 0.004));
  const turnover = clamp(
    0.122 +
      pressure * 0.38 +
      (B.roster[thief].steal - guard.handle) * 0.001 +
      (100 - A.energy[handler]) * 0.0007 +
      (fast ? 0.02 : slow ? -0.012 : 0) +
      (off === 7 ? 0.01 : 0),
    0.045,
    0.32
  );
  const lost = !intentional && coin(turnover);
  const seconds = Math.round(
    14 +
      (rand() + rand() - 1) * 12 -
      2 * o.tempo -
      (fast ? 4 : 0) +
      (slow ? 4 : 0) -
      (press ? 2 : 0)
  );
  f.elapsed = Math.min(
    r.remaining,
    r.shot,
    intentional ? 2 : Math.max(3, seconds - (lost ? 3 : 0) - (r.shot === 14 ? 5 : 0))
  );
  r.remaining -= f.elapsed;
  const hard = late && r.remaining <= 2;
  const three = coin(
    clamp(
      0.37 +
        (shooter.three - 70) / 160 +
        [0, 0.28, -0.24, -0.04, 0.04, -0.1, 0.03, 0.08, -0.27, 0][off] +
        [0, 0.09, -0.08, 0, 0, 0, 0.1, -0.1, 0.07, 0][def] +
        (late && r.score[b] - r.score[a] >= 3 ? 0.18 : 0),
      0.04,
      0.91
    )
  );
  const close = !three && coin(off === 8 || off === 2 ? 0.92 : 0.72);
  const type = (f.kind = three
    ? 'Three'
    : !close
      ? 'Pull-up'
      : coin(0.14) && shooter.inside >= 74
        ? 'Dunk'
        : coin(0.55)
          ? 'Layup'
          : 'Paint');
  const value = three ? 3 : 2;
  const distance = three
    ? 24 + rand() * 3
    : close
      ? type === 'Dunk'
        ? 1.4
        : 2 + rand() * 6
      : 11 + rand() * 10;
  const angle = (rand() - 0.5) * (three ? 2.05 : 2.65);
  f.spot = [
    a ? 5.25 + distance * Math.cos(angle) : 88.75 - distance * Math.cos(angle),
    25 + distance * Math.sin(angle),
  ];
  f.pass =
    handler !== who
      ? type === 'Dunk' && coin(0.4)
        ? 'Alley-oop'
        : coin(0.45)
          ? 'Bounce'
          : coin(0.35)
            ? 'Lob'
            : 'Direct'
      : 'Drive';
  const mismatch = close ? defender.paint : defender.perimeter;
  const scheme = [
    0,
    close ? -0.21 : 0.14,
    three ? -0.14 : 0.09,
    doubled ? -0.43 : 0.18,
    0.12,
    off === 3 ? -0.19 : 0.02,
    close ? -0.31 : 0.18,
    three ? -0.26 : 0.13,
    close ? -0.12 : 0.1,
    0.15,
  ][def];
  const baseline = three ? shooter.threePct : shooter.twoPct;
  const z =
    Math.log(baseline / (1 - baseline)) +
    (type === 'Dunk' ? 1.57 : close ? 0.21 : three ? 0 : -0.43) +
    0.14 +
    (65 - mismatch) * 0.004 +
    (energy - B.energy[marker]) * 0.002 -
    (100 - energy) * 0.003 +
    (quality.chemistry - 76) * 0.003 +
    (quality.shooting - 70) * 0.002 +
    (guard.passing - 65) * 0.002 +
    (rand() - 0.5) * 0.65 +
    scheme -
    pressure +
    (off === 3
      ? 0.08
      : off === 4
        ? (shooter.handle - 70) * 0.006
        : off === 7
          ? 0.07
          : slow
            ? 0.045
            : fast
              ? 0.02
              : 0) +
    (hard ? (shooter.clutch - 72) * 0.005 : 0) -
    (f.elapsed >= f.shot - 1 ? 0.17 : 0) -
    (f.elapsed < 4 ? 0.28 : 0);
  const prob = clamp(logistic(z), 0.12, 0.95);
  f.expected = +(value * prob * (1 - turnover)).toFixed(2);
  r.attack = b;
  r.shot = 24;
  let rebound = false;
  const foul = () => {
    B.fouls++;
    add(b, marker, 'pf');
    if (B.box[marker].pf >= 6) {
      const reserve = B.roster.some((_, i) => !B.on.includes(i) && B.box[i].pf < 6);
      if (reserve) f.disqualified = marker;
      else f.shortHanded = true;
    }
  };
  let free = 0;
  let retain = false;
  if (lost) {
    add(a, handler, 'to');
    if (coin(0.55)) {
      add(b, thief, 'stl');
      f.steal = thief;
      f.kind = 'Steal';
    } else f.kind = f.elapsed === 24 ? 'Shot clock violation' : 'Out of bounds';
  } else if (intentional || coin(0.033)) {
    foul();
    f.kind = intentional ? 'Intentional foul' : 'Reach-in foul';
    f.shooter = handler;
    if (B.fouls >= (r.q > 4 ? 4 : 5)) free = 2;
    else {
      retain = true;
      r.attack = a;
      r.shot = Math.max(14, f.shot - f.elapsed);
    }
  } else {
    const whistle = coin(
      clamp((close ? 0.176 : three ? 0.022 : 0.065) + pressure * 0.15, 0.01, 0.28)
    );
    const blocked = (f.block =
      !whistle &&
      coin(clamp(((close ? 0.085 : three ? 0.014 : 0.035) * defender.block) / 65, 0.005, 0.18)));
    if (blocked) add(b, marker, 'blk');
    if (whistle) foul();
    f.make = !blocked && coin(prob);
    if (!whistle || f.make) {
      add(a, who, 'fga');
      if (three) add(a, who, 'tpa');
    }
    if (f.make) {
      add(a, who, 'fg');
      add(a, who, 'pts', value);
      if (three) add(a, who, 'three');
      if (handler !== who && coin(0.72 + guard.passing * 0.0015)) add(a, handler, 'ast');
      f.points = value;
    }
    if (whistle) free = f.make ? 1 : value;
    else rebound = !f.make;
  }
  // When a sixth foul cannot be resolved with a legal substitute, preserve
  // five players, award a technical attempt and keep the normal restart.
  if (f.shortHanded) free++;
  f.ft = [];
  const taker = A.roster[f.shooter];
  for (let i = 0; i < free; i++) {
    const hit = coin(clamp(taker.ftPct - (100 - A.energy[f.shooter]) * 0.0006, 0.35, 0.99));
    add(a, f.shooter, 'fta');
    if (hit) {
      add(a, f.shooter, 'ft');
      add(a, f.shooter, 'pts');
    }
    f.ft.push(hit);
    rebound = !hit && !retain;
  }
  if (rebound && r.remaining) {
    const glass = analyze(B.on.map((i) => B.roster[i])).rebounding;
    const side = coin(
      clamp(0.258 + (quality.rebounding - glass) * 0.003 + (press ? 0.03 : 0), 0.11, 0.42)
    )
      ? a
      : b;
    const team = r.teams[side];
    const i = weighted(
      r,
      team.on,
      (x) => team.roster[x][side === a ? 'oreb' : 'dreb'] ** 2 * (0.55 + team.energy[x] * 0.0045)
    );
    add(side, i, 'reb');
    f.board = [side, i];
    if (side === a) {
      add(side, i, 'off');
      r.attack = a;
      r.shot = 14;
    }
  }
  const gained = (f.points || 0) + f.ft.filter(Boolean).length;
  r.score[a] += gained;
  for (const [s, t] of r.teams.entries()) {
    for (const [i, p] of t.roster.entries()) {
      if (t.on.includes(i)) {
        const active = (s === a && i === who) || (s === b && i === marker);
        const repeated =
          active && r.frame && (s === r.frame.a ? r.frame.shooter : r.frame.defender) === i;
        const cost =
          1 +
          (repeated ? 0.14 : 0) +
          (f.board?.[0] === s && f.board[1] === i ? 0.08 : 0) +
          (s === a
            ? (fast ? 0.3 : 0) + o.tempo * 0.09 + (i === who ? 0.11 : 0)
            : (press ? 0.4 : 0) + d.intensity * 0.18);
        t.energy[i] = clamp(t.energy[i] - cost * f.elapsed * 0.033 * (1.9 - p.stamina / 100));
        t.box[i].sec += f.elapsed;
        t.box[i].pm += gained * (s === a ? 1 : -1);
      } else t.energy[i] = clamp(t.energy[i] + f.elapsed * 0.065);
    }
  }
  f.energy = r.teams.map((t) => t.energy.map(Math.round));
  f.fouls = r.teams.map((t) => t.fouls);
  f.timeouts = r.teams.map((t) => t.timeouts);
  f.after = [...r.score];
  f.end = r.remaining;
  f.duration = Math.max(800, (1000 * f.elapsed) / r.settings.speed) + free * 900;
  const diff = r.score[0] - r.score[1],
    left = r.remaining + Math.max(0, 4 - r.q) * r.settings.minutes * 60;
  f.odds = Math.round(
    logistic(
      diff / (Math.sqrt(left / 15 + 1) * 1.12) +
        ((r.odds - 50) * 0.035 * left) / (r.settings.minutes * 240)
    ) * 100
  );
  if (r.q >= 4 && r.remaining === 0 && diff !== 0) f.odds = diff > 0 ? 100 : 0;
  const leadChange = f.before[a] <= f.before[b] && f.after[a] > f.after[b];
  r.run ??= [0, 0];
  if (gained) {
    r.run[a] += gained;
    r.run[b] = 0;
  }
  f.moment =
    f.steal != null
      ? 'Steal'
      : f.block
        ? 'Block'
        : gained && leadChange && r.q >= 4 && !r.remaining
          ? 'Game winner'
          : f.make && hard
            ? 'Buzzer beater'
            : f.make && free
              ? 'And one'
              : f.make && type === 'Dunk'
                ? 'Dunk'
                : gained && r.run[a] >= 8
                  ? r.run[a] + '–0 run'
                  : gained && late
                    ? 'Clutch basket'
                    : gained && leadChange
                      ? 'Lead change'
                      : f.make && type === 'Three'
                        ? 'Three-pointer'
                        : f.make && fast
                          ? 'Fast break'
                          : '';
  return f;
}
