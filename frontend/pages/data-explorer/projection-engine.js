import {
  num,
  ratio,
  mean,
  sum,
  clamp,
  keys,
  derived,
  combineLines,
  seasonLine,
  matchup,
} from './projection-stats.js';

// Scenario priors, not measured rotation splits. Minutes are redistributed
// when a starter / reserve would otherwise exceed a quarter's capacity.
export const model = {
  recent: 0.5,
  rotationPrior: 8,
  ratePrior: 120,
  starter: [10, 8, 10, 8],
  reserve: [4, 6, 4, 6],
  load: {
    minute: 1.5,
    recent: 0.35,
    game: 3,
    consecutive: 12,
    pace: 0.4,
    usage: 0.3,
    rest: 3,
    recovery: 0.45,
  },
};
const four = [0, 1, 2, 3];
const blend = (a, b, w) => (num(a) && num(b) ? a + (b - a) * w : a);
export function distribute(minutes, weights) {
  const values = weights.map(() => 0);
  let remaining = clamp(minutes, 0, 48);
  for (let pass = 0; pass < 4 && remaining > 1e-10; pass++) {
    const available = weights.map((w, i) => (values[i] >= 12 ? 0 : Math.max(0.01, w)));
    const total = sum(available);
    if (!total) break;
    const chunk = remaining;
    for (const i of four) {
      const add = Math.min(12 - values[i], (available[i] / total) * chunk);
      values[i] += add;
      remaining -= add;
    }
  }
  return values;
}
function rotation(base, log, starter, minutes) {
  const prior = distribute(base.min, starter ? model.starter : model.reserve);
  return distribute(
    minutes,
    four.map((i) => prior[i] * model.rotationPrior + sum(log.map((g) => g.quarters[i].min)))
  );
}
function expectedMinutes(base, log, w) {
  return clamp(
    blend(base.min, mean(log.slice(-5).map((g) => g.min)), w * Math.min(log.length / 5, 1)),
    0,
    48
  );
}
function gameRate(rows, k) {
  const valid = rows.filter((g) => num(g[k]) && g.min > 0);
  return ratio(sum(valid.map((g) => g[k])), sum(valid.map((g) => g.min)));
}
function rate(base, log, k, w) {
  const season = ratio(base[k], base.min);
  const last = blend(gameRate(log.slice(-10), k), gameRate(log.slice(-5), k), 0.4);
  return blend(season, last, w * Math.min(log.length / 10, 1));
}
// Volume and accuracy are estimated separately. Anchor small quarter samples
// to the player's season rate, including missed attempts in the denominator.
function line(base, log, i, minutes, w, context = [], factors = {}, tempo = 1, usage = 1) {
  const result = { min: minutes };
  const local = log.map((g) => g.quarters[i]),
    sample = sum(local.map((r) => r.min));
  const adjust = (v, k) => {
    let value = v;
    for (const rows of context)
      value = blend(value, gameRate(rows, k), (0.3 * rows.length) / (rows.length + 6));
    const overall = gameRate(log, k),
      qRate = gameRate(local, k);
    if (overall > 0 && num(qRate))
      value *= 1 + (clamp(qRate / overall - 1, -1, 1) * sample) / (sample + model.ratePrior);
    return value;
  };
  for (const k of keys) {
    if (['min', 'two', 'three', 'ft'].includes(k)) continue;
    const v = rate(base, log, k, w);
    const involved = [
      'twoA',
      'ta',
      'fta',
      'to',
      'paint',
      'mid',
      'second',
      'rim',
      'rimA',
      'paintA',
      'midA',
    ].includes(k);
    result[k] = num(v)
      ? adjust(v, k) * minutes * tempo * (factors[k] ?? 1) * (involved ? usage : 1)
      : null;
  }
  for (const [k, a] of [
    ['two', 'twoA'],
    ['three', 'ta'],
    ['ft', 'fta'],
  ]) {
    const attempts = result[a],
      season = ratio(base[k], base[a]);
    if (!num(attempts) || !num(season)) {
      result[k] =
        attempts === 0
          ? 0
          : num(base[k]) && !num(attempts)
            ? rate(base, log, k, w) * minutes * tempo * (factors[k] ?? 1) * usage
            : null;
      continue;
    }
    const pct = (rows) => ratio(sum(rows.map((r) => r[k])), sum(rows.map((r) => r[a])));
    const recent = log.slice(-10);
    let accuracy = blend(season, pct(recent), w * Math.min(1, sum(recent.map((r) => r[a])) / 80));
    const diff = pct(local) - pct(log);
    if (num(pct(local))) accuracy += (diff * sample) / (sample + model.ratePrior);
    result[k] = attempts * clamp(accuracy * (factors[k] ?? 1), 0, 1);
  }
  if (num(result.paint) && num(result.two))
    result.paint = Math.min(2 * result.two, result.paint * (factors.two ?? 1));
  if (num(result.mid) && num(result.two) && num(result.paint))
    result.mid = Math.max(0, 2 * result.two - (result.paint ?? 0));
  if (num(result.second) && num(result.two) && num(result.three))
    result.second = Math.min(2 * result.two + 3 * result.three, result.second);
  return derived(result);
}
function asAverage(rows) {
  const result = combineLines(rows);
  return derived(Object.fromEntries(keys.map((k) => [k, ratio(result[k], rows.length)])));
}
// Expanding-window calibration uses only earlier regulation games. No final
// season rates, current opponent ranks, or future injury/appearance information.
export function backtest(log) {
  const candidates = [0, 0.25, model.recent],
    errors = candidates.map(() => []),
    baseline = [],
    forecast = [];
  for (let i = 5; i < log.length; i++) {
    const past = log.slice(0, i),
      base = asAverage(past),
      actual = log[i].pts;
    if (!num(actual) || !base.min || !num(base.pts)) continue;
    const chosen = choose();
    baseline.push(actual - base.pts);
    candidates.forEach((w, j) => {
      const rot = rotation(base, past, base.min >= 26, expectedMinutes(base, past, w));
      const predicted = sum(rot.map((minutes, q) => line(base, past, q, minutes, w).pts));
      errors[j].push(actual - predicted);
    });
    forecast.push(errors[chosen].at(-1));
  }
  function choose() {
    if (errors[0].length < 8) return 2;
    const mae = errors.map((xs) => mean(xs.map(Math.abs)));
    return mae.indexOf(Math.min(...mae));
  }
  const score = (xs) => ({
    mae: mean(xs.map(Math.abs)),
    rmse: xs.length ? Math.sqrt(mean(xs.map((x) => x * x))) : null,
  });
  return {
    n: forecast.length,
    model: score(forecast),
    baseline: score(baseline),
    weight: candidates[choose()],
    errors: forecast,
  };
}
// For a fractional attempt projection N, use floor(N) and ceil(N) with
// probabilities 1-frac(N) and frac(N). This preserves E[M]=N*p exactly.
export function distribution(n, p) {
  if (!num(n) || n < 0 || n > 500 || (!num(p) && n !== 0) || p < 0 || p > 1) return null;
  if (n === 0) return [1, 0, 0, 0, 0, 0, 0];
  const bins = Array(7).fill(0),
    f = n % 1;
  let mass = [1];
  for (let a = 0; a <= Math.ceil(n); a++) {
    if (a >= Math.floor(n))
      mass.forEach((v, i) => (bins[Math.min(6, i)] += v * (a === Math.floor(n) ? 1 - f : f)));
    const next = Array(a + 2).fill(0);
    mass.forEach((v, i) => {
      next[i] += v * (1 - p);
      next[i + 1] += v * p;
    });
    mass = next;
  }
  const total = sum(bins);
  return bins.map((v) => v / total);
}
export function fatigue(minutes, q, { pace, usage, rest }, recent, week) {
  const c = model.load;
  if (!num(minutes)) return null;
  return clamp(
    minutes * c.minute +
      (num(recent) ? (recent - 24) * c.recent : 0) +
      (week ?? 0) * c.game +
      (rest === 0 ? c.consecutive : 0) +
      ((pace ?? 100) - 100) * c.pace +
      ((usage ?? 20) - 20) * c.usage -
      Math.min(3, rest ?? 0) * c.rest -
      (12 * q - minutes) * c.recovery,
    0,
    100
  );
}
function priorLoad(log, target, coverage) {
  const previous = num(target) ? log.filter((g) => g.day < target) : log;
  const week =
    num(coverage) && target - coverage >= 7 ? previous.filter((g) => target - g.day <= 7) : null;
  return {
    recent: previous.length >= 5 ? mean(previous.slice(-5).map((g) => g.min)) : null,
    week: week?.length ?? null,
    weekMin: week ? sum(week.map((g) => g.min)) : null,
  };
}
export function prepare(player, history) {
  const base = seasonLine(player),
    log = history.log;
  const starter = num(player.total?.games_started)
    ? player.total.games_started * 2 >= player.total.games_played
    : base.min >= 26;
  const test = backtest(log),
    w = test.weight;
  const available = base.min > 0;
  const minutes = available ? expectedMinutes(base, log, w) : null;
  const rotationDefault = available ? rotation(base, log, starter, minutes) : four.map(() => null);
  const weights = available ? rotation(base, log, starter, base.min) : rotationDefault;
  const reference = log.length
    ? four.map((i) => asAverage(log.map((g) => g.quarters[i])))
    : weights.map((m) =>
        derived(
          Object.fromEntries(
            keys.map((k) => [k, num(m) && num(base[k]) ? (base[k] * m) / base.min : null])
          )
        )
      );
  const timeline = log.map((g, i) => {
    const past = priorLoad(log, g.day, history.coverageStart);
    const rest = i ? Math.max(0, g.day - log[i - 1].day - 1) : null;
    let elapsed = 0;
    const quarters = g.quarters.map((r, j) => ({
      ...r,
      load: fatigue((elapsed += r.min), j + 1, { rest }, past.recent, past.week),
    }));
    return { ...g, quarters, load: quarters[3].load };
  });
  return {
    player,
    base,
    available,
    log,
    timeline,
    test,
    reference,
    rotationDefault,
    history,
    work: priorLoad(log, history.nextDay, history.coverageStart),
  };
}
export function predict(source, league, opponent, custom = {}) {
  const { player, base, log, available, rotationDefault, history, work, test } = source;
  const match = matchup(league, opponent, player.records.keys().next().value, base);
  const defaults = {
    rotation: rotationDefault,
    pace: match.pace,
    usage: match.usage,
    venue: 'Either',
    rest: history.rest,
  };
  const settings = { ...defaults, ...custom };
  const { rotation: rot, pace, usage, venue, rest } = settings;
  if (
    (rest != null && (!Number.isInteger(rest) || rest < 0)) ||
    (pace != null && (!num(pace) || pace <= 0)) ||
    (usage != null && (!num(usage) || usage < 0 || usage > 100))
  )
    throw RangeError('Invalid settings');
  if (available && (rot.length !== 4 || rot.some((m) => !num(m) || m < 0 || m > 12)))
    throw RangeError('Invalid rotation');
  const vs = log.filter((g) => g.opp.id === opponent);
  const context = [vs];
  if (venue !== 'Either') context.push(log.filter((g) => g.home === (venue === 'Home')));
  if (num(rest))
    context.push(
      log.filter((g, i) => i && Math.min(3, g.day - log[i - 1].day - 1) === Math.min(3, rest))
    );
  const tempo = ratio(pace, match.teamPace ?? 100) ?? 1,
    volume = ratio(usage, match.usage) ?? 1;
  let elapsed = 0;
  const quarters = rot.map((minutes, i) => {
    if (!available) return {};
    const row = line(base, log, i, minutes, test.weight, context, match.factors, tempo, volume);
    row.load = fatigue((elapsed += minutes), i + 1, settings, work.recent, work.week);
    row.elapsed = elapsed;
    row.usage = minutes > 0 ? usage : null;
    return row;
  });
  const full = available ? combineLines(quarters) : {};
  full.usage = elapsed > 0 ? usage : null;
  full.load = quarters[3].load;
  full.elapsed = full.min;
  const errors = [...test.errors].sort((a, b) => a - b);
  const interval =
    errors.length >= 12 && num(full.pts) && !Object.keys(custom).length
      ? [0.1, 0.9].map((p) => Math.max(0, full.pts + errors[Math.floor((errors.length - 1) * p)]))
      : null;
  const reliable =
    interval &&
    work.recent !== null &&
    match.opp?.games >= 10 &&
    Math.abs(work.recent - base.min) < 5 &&
    test.model.rmse < Math.max(5, base.pts * 0.45);
  return {
    ...source,
    base: { ...base, usage: match.usage },
    quarters,
    full,
    match,
    vs,
    defaults,
    settings,
    interval,
    reliability: reliable ? 'Moderate' : 'Limited',
  };
}
