import { recordEffects } from './performance.js';
// The presentation clock preserves stopped-clock plays in provider sequence.
export const sides = ['away', 'home'];
export const period = (q) => (q > 4 ? 'OT' + (q - 4) : 'Q' + q);
export const duration = (q) => (q > 4 ? 300 : 720);
export const stamp = (t) =>
  [Math.floor(Math.max(t, 0) / 60), Math.floor(Math.max(t, 0) % 60)]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
const seconds = (s) => {
  let [m, t] = String(s).split(':');
  return +m * 60 + +t;
};
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b));
export const empty = () => ({
  pts: 0,
  reb: 0,
  oreb: 0,
  dreb: 0,
  streak: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  to: 0,
  pf: 0,
  fg: 0,
  fga: 0,
  three: 0,
  ta: 0,
  ft: 0,
  fta: 0,
  paint: 0,
  fast: 0,
  second: 0,
  min: 0,
  pm: 0,
});
const counters = {
  assist: 'ast',
  rebound: 'reb',
  turnover: 'to',
  block: 'blk',
  steal: 'stl',
  personalfoul: 'pf',
};
function credit(row, s, flags) {
  if (counters[s.type]) row[counters[s.type]]++;
  if (s.type === 'rebound') {
    if (s.rebound_type === 'offensive') row.oreb++;
    if (s.rebound_type === 'defensive') row.dreb++;
  }
  if (s.type === 'fieldgoal')
    row.streak = s.made ? Math.max(0, row.streak) + 1 : Math.min(0, row.streak) - 1;
  if (!['fieldgoal', 'freethrow'].includes(s.type)) return;
  const ft = s.type === 'freethrow';
  row[ft ? 'fta' : 'fga']++;
  if (s.three_point_shot) row.ta++;
  if (!s.made) return;
  row[ft ? 'ft' : 'fg']++;
  if (s.three_point_shot) row.three++;
  const n = s.points ?? (ft ? 1 : s.three_point_shot ? 3 : 2);
  row.pts += n;
  if (flags.includes('pointsinthepaint')) row.paint += n;
  if (flags.includes('fastbreak')) row.fast += n;
  if (flags.includes('2ndchance')) row.second += n;
}
function normalize(data) {
  const records = new Map(),
    deleted = new Set((data.deleted_events || []).map((e) => e.id || e));
  for (const [i, p] of (data.periods || []).entries()) {
    const q = p.sequence || (p.type === 'overtime' ? 4 + p.number : p.number) || i + 1;
    for (const e of p.events || []) {
      if (deleted.has(e.id)) continue;
      const older = records.get(e.id);
      if (older?.updated > e.updated) continue;
      records.set(e.id || Symbol(), {
        ...e,
        q,
        statistics: e.statistics || [],
        type: e.event_type || '',
        flags: (e.qualifiers || []).map((f) => f.qualifier),
      });
    }
  }
  return [...records.values()]
    .filter((e) => !e.deleted && e.overturned !== true)
    .sort((a, b) => a.q - b.q || a.sequence - b.sequence || a.number - b.number);
}
export function indexGame(data, summary = {}, game = {}, { periodSeconds = duration, fx } = {}) {
  const events = normalize(data);
  if (!events.length) throw Error('No recorded plays are available for this game.');
  const clubs = sides.map((k) => ({ ...game[k], ...data[k] }));
  const side = (t) => (t?.id ? clubs.findIndex((c) => c.id === t.id) : -1);
  const people = new Map(),
    starters = [[], []],
    directions = new Map();
  function register(p, k) {
    if (!p?.id || k < 0) return;
    const prior = people.get(p.id);
    if (prior && prior.k !== k) return;
    people.set(p.id, {
      ...prior,
      ...p,
      k,
      full_name:
        p.full_name ||
        prior?.full_name ||
        [p.first_name, p.last_name].filter(Boolean).join(' ') ||
        'Unknown',
    });
  }
  sides.forEach((key, k) => {
    for (const p of summary[key]?.players || []) {
      register(p, k);
      if (p.starter) starters[k].push(p.id);
    }
  });
  for (const e of events) {
    sides.forEach((key, k) => e.on_court?.[key]?.players?.forEach((p) => register(p, k)));
    for (const s of e.statistics) register(s.player, side(s.team));
    const sub = e.substitution || e;
    const subTeam = side(sub.team || e.attribution);
    for (const player of [sub.player_in, sub.incoming_player, sub.player_out, sub.outgoing_player])
      register(player, subTeam);
    e.shot = e.statistics.find((s) => ['fieldgoal', 'freethrow'].includes(s.type));
    e.assist = e.statistics.find((s) => s.type === 'assist')?.player;
    e.action =
      e.shot ||
      e.statistics.find((s) => ['turnover', 'personalfoul', 'rebound'].includes(s.type)) ||
      e.statistics[0];
    e.k = side(e.shot?.team || e.attribution || e.action?.team);
    e.actor = e.actorOverride ?? e.action?.player?.id;
    e.ids = e.statistics.map((s) => s.player?.id).filter(Boolean);
    const l = e.location;
    if (
      Number.isFinite(l?.coord_x) &&
      Number.isFinite(l.coord_y) &&
      l.coord_x >= 0 &&
      l.coord_x <= 1128 &&
      l.coord_y >= 0 &&
      l.coord_y <= 600
    )
      e.xy = [l.coord_x / 12, l.coord_y / 12];
    if (e.k >= 0 && e.shot && e.attribution?.team_basket)
      directions.set(e.q, (e.attribution.team_basket === 'right') !== !!e.k);
  }
  const periods = [],
    slots = starters.map((ids, k) =>
      Array.from({ length: 5 }, (_, i) => {
        const id = ids[i];
        if (id && people.get(id)?.k === k && ids.indexOf(id) === i) return id;
        const unknown = '?' + k + i;
        people.set(unknown, { id: unknown, k, unknown: true, full_name: 'Unconfirmed' });
        return unknown;
      })
    );
  let verified = slots.map((a) => a.every((id) => !people.get(id).unknown));
  const rows = new Map([...people.keys()].map((id) => [id, empty()])),
    totals = [empty(), empty()];
  let last = 0,
    t = 0,
    score = [0, 0],
    leader = 0,
    changes = 0,
    run = [0, 0],
    best = [0, 0],
    lead = [0, 0],
    pos = -1,
    counts = [0, 0],
    fouls,
    bonus,
    qs,
    prev;
  const snapshots = [];
  let tracked = true;
  const workload = fx?.workload ?? 2280;
  for (const [i, e] of events.entries()) {
    const start = prev?.q !== e.q;
    if (start) {
      last = periodSeconds(e.q);
      fouls = [0, 0];
      bonus = [false, false];
      qs = [...score];
      pos = -1;
      periods.push({ q: e.q, t, i });
    }
    const clock = e.secondsLeft ?? seconds(e.clock_decimal || e.clock);
    e.left = Number.isFinite(clock) ? clamp(clock, 0, last) : last;
    const dt = last - e.left;
    last = e.left;

    e.i = i;
    e.dead = /timeout|review|stoppage|lineup|substitution|endperiod|startperiod|ejection/.test(
      e.type
    );
    t = e.presentationTime ?? t + Math.max(dt, e.dead ? 1 : e.shot ? 1.7 : 0.65);
    e.t = t;
    // A workload threshold can occur between events, even on a stretched replay clock.
    for (const id of slots.flat()) {
      const row = rows.get(id);
      const startTime = prev?.t ?? 0;
      if (row.min < workload && row.min + dt >= workload)
        row.workloadAt = startTime + ((workload - row.min) * (t - startTime)) / dt;
      row.min += dt;
    }
    e.subs = [];
    sides.forEach((key, k) => {
      const roster = slots[k],
        before = roster.slice();
      const valid = (id) => id && people.get(id)?.k === k;
      const list = [...new Set((e.on_court?.[key]?.players || []).map((p) => p.id).filter(valid))];
      if (list.length === 5) {
        const incoming = list.filter((id) => !roster.includes(id));
        roster.forEach((id, j) => {
          if (!list.includes(id)) roster[j] = incoming.shift();
        });
        verified[k] = true;
      } else {
        const sub = e.substitution || e;
        const member = (x) => (typeof x === 'string' ? x : x?.id);
        const out = member(sub.player_out || sub.outgoing_player),
          incoming = member(sub.player_in || sub.incoming_player);
        if (valid(incoming) && roster.includes(out) && !roster.includes(incoming))
          roster[roster.indexOf(out)] = incoming;
        for (const id of [...list, ...e.ids.filter(valid)]) {
          if (roster.includes(id)) continue;
          const j = roster.findIndex((a) => people.get(a).unknown);
          if (j >= 0) {
            roster[j] = id;
            verified[k] = false;
          }
        }
        if (list.length && list.some((id) => !roster.includes(id))) verified[k] = false;
      }
      roster.forEach((id, j) => {
        if (id !== before[j] && prev && !people.get(before[j]).unknown)
          e.subs.push([before[j], id]);
      });
    });
    e.line = slots.flat();
    e.verified = verified.every(Boolean);
    if (!e.verified && dt > 0) tracked = false;
    e.tracked = tracked && e.verified;
    e.ids.push(...e.subs.flat());
    const earned = [0, 0];
    for (const s of e.statistics) {
      const k = side(s.team) >= 0 ? side(s.team) : (people.get(s.player?.id)?.k ?? e.k);
      if (k < 0) continue;
      const old = totals[k].pts;
      credit(totals[k], s, e.flags);
      earned[k] += totals[k].pts - old;
      if (rows.has(s.player?.id) && people.get(s.player.id).k === k)
        credit(rows.get(s.player.id), s, e.flags);
      if (s.type === 'personalfoul' && !e.statistics.some((a) => a.type === 'offensivefoul'))
        fouls[k]++;
    }
    for (const id of new Set(e.ids)) if (rows.has(id)) recordEffects(rows.get(id), t, fx);
    if (e.flags.includes('inpenalty') && e.k >= 0) bonus[1 - e.k] = true;
    e.fouls = [...fouls];
    e.bonus = [...bonus];
    const next = sides.map((k, j) => e[k + '_points'] ?? score[j] + earned[j]);
    e.delta = next.map((v, k) => v - score[k]);
    score = e.score = next;
    e.diff = score[0] - score[1];
    const sign = Math.sign(e.diff);
    if (sign && leader && sign !== leader) {
      changes++;
      e.change = true;
    }
    if (sign) leader = sign;
    for (let k = 0; k < 2; k++) {
      if (e.delta[k] > 0) {
        run[k] += e.delta[k];
        run[1 - k] = 0;
        best[k] = Math.max(run[k], best[k]);
      }
      lead[k] = Math.max(lead[k], score[k] - score[1 - k]);
      for (const id of slots[k]) rows.get(id).pm += e.delta[k] - e.delta[1 - k];
    }
    e.points = Math.max(0, ...e.delta);
    e.offense = e.shot && e.k >= 0 ? e.k : pos >= 0 ? pos : e.k;
    const after = side(e.possession);
    const takeaway = e.statistics.find((s) => s.type === 'steal');
    const rebound = e.statistics.find((s) => s.type === 'rebound');
    const inferred =
      takeaway || rebound
        ? side((takeaway || rebound).team)
        : e.k >= 0 && (e.type === 'turnover' || (e.shot?.type === 'fieldgoal' && e.shot.made))
          ? 1 - e.k
          : -1;
    const nextPos = after >= 0 ? after : inferred >= 0 ? inferred : e.offense;
    e.newPossession = nextPos >= 0 && nextPos !== pos;
    if (e.newPossession) counts[nextPos]++;
    pos = e.pos = nextPos;
    e.right = e.attackingRight ?? (directions.get(e.q) ?? e.q <= 2) !== (e.offense === 1);
    if (e.shot && e.xy && !e.attribution?.team_basket && !directions.has(e.q))
      e.right = e.xy[0] > 47;
    e.tags = [e.type, ...e.statistics.map((s) => s.type), e.shot?.shot_type, e.description]
      .join(' ')
      .toLowerCase();
    e.clutch = e.q >= 4 && e.left <= (fx ? 40 : 300) && Math.abs(e.diff) <= 5;
    e.comeback =
      e.points > 0 && e.k >= 0 && lead[1 - e.k] >= 10 && score[e.k] <= score[1 - e.k] + 3;
    e.analytics = { changes, lead: [...lead], run: [...run], best: [...best], counts: [...counts] };
    e.quarter = score.map((n, k) => n - qs[k]);
    periods.at(-1).points = e.quarter;
    // Full snapshots of the small box score make random access independent of game length.
    snapshots.push({
      rows: new Map([...rows].map(([id, row]) => [id, { ...row }])),
      totals: totals.map((row) => ({ ...row })),
    });
    prev = e;
  }
  const first = events[0],
    initial = {
      ...first,
      i: -1,
      t: 0,
      left: periodSeconds(first.q),
      score: [0, 0],
      diff: 0,
      points: 0,
      quarter: [0, 0],
      pos: -1,
      fouls: [0, 0],
      bonus: [],
      description: 'Opening tip',
      analytics: { lead: [0, 0], best: [0, 0], changes: 0, counts: [0, 0], run: [0, 0] },
      subs: [],
      type: 'ready',
      shot: null,
      actor: null,
      ids: [],
      statistics: [],
      shot_clock: null,
    };
  const zero = {
    rows: new Map([...rows.keys()].map((id) => [id, empty()])),
    totals: [empty(), empty()],
  };
  function at(time) {
    let lo = 0,
      hi = events.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (events[mid].t <= time) lo = mid + 1;
      else hi = mid;
    }
    const e = events[lo - 1] || initial,
      b = events[lo] || e;
    const u = clamp((time - e.t) / (b.t - e.t || 1)),
      elapsed = b.q === e.q ? (e.left - b.left) * u : 0;
    return { e, b, u, elapsed, time, fx, left: e.left - elapsed, ...(snapshots[lo - 1] || zero) };
  }
  const gaps = [];
  const fields = {
    pts: 'points',
    reb: 'rebounds',
    ast: 'assists',
    blk: 'blocks',
    stl: 'steals',
    to: 'turnovers',
    fg: 'field_goals_made',
    fga: 'field_goals_att',
    three: 'three_points_made',
    ta: 'three_points_att',
    ft: 'free_throws_made',
    fta: 'free_throws_att',
    pf: 'personal_fouls',
  };
  sides.forEach((key, k) => {
    const final = summary[key]?.points ?? data[key]?.points ?? game[key + '_points'];
    if (final != null && score[k] !== final)
      gaps.push(clubs[k].alias + ' score ' + score[k] + ' / ' + final);
    for (const [a, b] of Object.entries({
      ...fields,
      reb: 'total_rebounds',
      to: 'total_turnovers',
      paint: 'points_in_paint',
      fast: 'fast_break_pts',
      second: 'second_chance_pts',
    })) {
      const official = summary[key]?.statistics?.[b];
      if (official != null && totals[k][a] !== official)
        gaps.push(clubs[k].alias + ' ' + a + ' ' + totals[k][a] + ' / ' + official);
    }
    for (const p of summary[key]?.players || []) {
      const minutes = seconds(p.statistics?.minutes);
      const row = rows.get(p.id);
      if (tracked && row && Number.isFinite(minutes) && Math.round(row.min) !== minutes)
        gaps.push(
          p.full_name + ' MIN ' + stamp(Math.round(row.min)) + ' / ' + p.statistics.minutes
        );
      for (const [a, b] of Object.entries({ ...fields, ...(tracked ? { pm: 'pls_min' } : {}) })) {
        const v = p.statistics?.[b];
        if (v != null && rows.get(p.id)?.[a] !== v)
          gaps.push(
            p.full_name + ' ' + a.toUpperCase() + ' ' + (rows.get(p.id)?.[a] ?? '—') + ' / ' + v
          );
      }
    }
  });
  return {
    events,
    people,
    clubs,
    periods,
    at,
    total: t,
    gaps,
    summary: !!summary.home,
    flags: new Set(events.flatMap((e) => e.flags)),
  };
}

export const filters = [
  'All plays',
  'Scoring plays',
  'Three-pointers',
  'Dunks',
  'Layups',
  'Assists',
  'Blocks',
  'Steals',
  'Turnovers',
  'Fouls',
  'Free throws',
  'Clutch moments',
  'Last two minutes',
  'Comebacks',
  'Substitutions',
  'Missed shots',
  'Rebounds',
  'Injuries',
];
export function matches(e, f) {
  return [
    true,
    e.points > 0,
    e.shot?.three_point_shot,
    e.tags.includes('dunk'),
    e.tags.includes('layup'),
    !!e.assist,
    e.tags.includes('block'),
    e.tags.includes('steal'),
    e.tags.includes('turnover'),
    e.tags.includes('foul'),
    e.shot?.type === 'freethrow',
    e.clutch,
    e.q >= 4 && e.left <= 120,
    e.comeback,
    e.subs.length > 0,
    !!e.shot && e.shot.made === false,
    e.statistics.some((s) => s.type === 'rebound'),
    /injur/.test(e.tags),
  ][f];
}
export function clips(events) {
  const result = [];
  for (const e of events) {
    const a = Math.max(0, e.t - 4),
      end = e.t + 1.3;
    if (result.length && a <= result.at(-1)[1]) result.at(-1)[1] = end;
    else result.push([a, end]);
  }
  return result;
}
