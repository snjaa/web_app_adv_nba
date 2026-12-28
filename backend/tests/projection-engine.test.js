import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import {
  derived,
  combineLines,
  leagueProfile,
  seasonLine,
} from '../../frontend/pages/data-explorer/projection-stats.js';
import {
  backtest,
  predict,
  prepare,
  distribute,
  fatigue,
  distribution,
} from '../../frontend/pages/data-explorer/projection-engine.js';
import { gameLines, historyFor } from '../../frontend/pages/data-explorer/projection-history.js';
import { locations } from '../../frontend/pages/data-explorer/projection-court.js';
import { tone } from '../../frontend/pages/data-explorer/projection-ui.js';

const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-8, a + ' vs ' + b);
// Read the very same gzip chunks as the Worker, without network traffic.
const sql = readFileSync(
  new URL('../../migrations/0002_nba_snapshot.sql', import.meta.url),
  'utf8'
);
const archive = new Map();
for (const [, path, hex] of sql.matchAll(/VALUES \('([^']+)', \d+, X'([^']+)'/g)) {
  if (!archive.has(path)) archive.set(path, []);
  archive.get(path).push(Buffer.from(hex, 'hex'));
}
const feeds = (ext) =>
  [...archive]
    .filter(([path]) => path.endsWith(ext))
    .map(([, parts]) => JSON.parse(gunzipSync(Buffer.concat(parts))));
const [pbp] = feeds('/pbp.json'),
  teams = feeds('/statistics.json');
const league = leagueProfile({ teams, feeds: new Map(teams.map((t) => [t.id, t])), standings: [] });
const home = teams.find((t) => t.alias === 'HOU'),
  player = home.players.find((p) => p.full_name === 'Amen Thompson');
const withRecords = (p, t = home) => ({ ...p, records: new Map([[t.id, p]]) });
const lines = gameLines(pbp);
const quarters = lines[player.id].quarters.map(derived);
const one = { quarters, ...combineLines(quarters), day: 10, opp: pbp.home, home: false };
const source = prepare(withRecords(player), { log: [one], rest: 2, nextDay: 13 });
const scenario = (settings = {}) => predict(source, league, pbp.home.id, settings);

test('archived double overtime stops at the 104–104 regulation score', () => {
  for (const side of [true, false]) {
    const players = Object.values(lines).filter((p) => p.home === side);
    const total = combineLines(players.flatMap((p) => p.quarters));
    close(total.pts, 104);
    close(total.min, 240);
  }
  assert.throws(
    () => gameLines({ ...pbp, periods: pbp.periods.slice(0, 2) }),
    /Missing regulation/
  );
});
test('all archived players with minutes reconcile shooting, boards, box scores and bounded rotations', () => {
  let count = 0;
  for (const team of teams)
    for (const entry of team.players) {
      const src = prepare(withRecords(entry, team), { log: [], rest: null });
      if (!src.available) continue;
      const { full, quarters } = predict(src, league, teams.find((t) => t !== team).id);
      for (const r of [full, ...quarters]) {
        close(r.pts, r.two * 2 + r.three * 3 + r.ft);
        close(r.fg, r.two + r.three);
        close(r.fga, r.ta + r.twoA);
        close(r.reb, r.oreb + r.dreb);
        assert.ok(r.ta >= r.three && r.twoA >= r.two && r.fta >= r.ft);
        for (const k of ['fgPct', 'threePct', 'ftPct', 'twoPct'])
          assert.ok(r[k] === null || (r[k] >= 0 && r[k] <= 100));
      }
      close(
        full.pts,
        quarters.reduce((s, r) => s + r.pts, 0)
      );
      if (full.fga) close(full.fgPct, (full.fg / full.fga) * 100);
      count++;
    }
  assert.ok(count > 50);
});
test('clock constraints and customized rotations affect only the selected minutes', () => {
  for (let m = 0; m <= 48; m += 0.125) {
    const r = distribute(m, [0, 0, 1, 90]);
    close(
      r.reduce((a, b) => a + b, 0),
      m
    );
    assert.ok(r.every((v) => v >= 0 && v <= 12));
  }
  const zero = scenario({ rotation: [12, 0, 12, 9.5] });
  close(zero.full.min, 33.5);
  close(zero.quarters[1].pts, 0);
  assert.throws(() => scenario({ rotation: [12, 12, 12, 12.1] }), RangeError);
  assert.notEqual(scenario().quarters[0].pts, scenario().quarters[1].pts);
  assert.ok(scenario({ rest: 0 }).full.load > scenario({ rest: 3 }).full.load);
  assert.equal(fatigue(48, 4, { pace: 135, usage: 40, rest: 0 }, 40, 5), 100);
  assert.equal(fatigue(0, 4, { rest: 10 }, 0, 0), 0);
  assert.equal(scenario().interval, null);
  assert.equal(tone(1, 2, true), 'positive');
  assert.equal(tone(1, 2), 'negative');
});
test('shot zone projections reconcile by period and group when locations are sparse', () => {
  const m = scenario();
  for (const [q, row] of [m.full, ...m.quarters].entries()) {
    const zones = locations(m, row, q);
    close(
      zones.reduce((n, z) => n + z.hits, 0),
      row.fg
    );
    close(
      zones.reduce((n, z) => n + z.attempts, 0),
      row.fga
    );
    close(
      zones.reduce((n, z) => n + z.expected, 0),
      row.pts - row.ft
    );
    for (const z of zones) assert.ok(z.hits <= z.attempts);
  }
});
test('fractional binomial mixture conserves mass, attainable outcomes and mean', () => {
  for (const a of [0, 0.4, 1, 2.8, 5, 6, 11.3, 25])
    for (const p of [0, 0.1, 0.47, 1]) {
      const bins = distribution(a, p);
      close(
        bins.reduce((x, y) => x + y),
        1
      );
      assert.ok(bins.every((v, i) => v >= 0 && v <= 1 && (i <= Math.ceil(a) || !v)));
      if (a <= 6)
        close(
          bins.reduce((s, v, i) => s + v * i, 0),
          p * a
        );
    }
  assert.equal(distribution(null, null), null);
  assert.equal(distribution(2, null), null);
});
test('walk-forward tuning uses no future observations', () => {
  // Controlled fixtures only. Never report these as historical errors.
  const games = Array.from({ length: 22 }, (_, i) => {
    const quarters = one.quarters.map((q) => derived({ ...q, ft: i % 4, fta: 4 }));
    return { ...one, day: 10 + i * 2, quarters, ...combineLines(quarters) };
  });
  const early = backtest(games.slice(0, 17)),
    all = backtest(games);
  assert.deepEqual(all.errors.slice(0, 12), early.errors);
  assert.ok(all.model.mae >= 0 && all.baseline.rmse >= 0);
  const src = prepare(withRecords(player), { log: games, nextDay: 54, rest: 1, coverageStart: 10 });
  assert.equal(predict(src, league, pbp.home.id).interval.length, 2);
  assert.equal(predict(src, league, pbp.home.id, { rest: 0 }).interval, null);
});
test('partial and canceled feeds never silently become measured zeros', async () => {
  const p = withRecords({ total: { games_played: 2 }, average: { points: 4 } });
  const average = seasonLine(p);
  assert.equal(average.pts, 4);
  assert.equal(average.three, null);
  assert.ok(!prepare(p, { log: [] }).available);
  const c = new AbortController();
  const task = historyFor(p, { schedule: async () => ({ data: { games: [] } }) }, c.signal, () =>
    assert.fail()
  );
  c.abort();
  await assert.rejects(task, { name: 'AbortError' });
});
test('retrying a failed game and switching players cancels a manual read without stale updates', async (t) => {
  const controller = new AbortController();
  const schedule = async () => ({
    data: {
      games: [
        { id: pbp.id, home: pbp.home, away: pbp.away, status: 'closed', scheduled: pbp.scheduled },
      ],
    },
  });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_, { signal }) => {
    if (++calls === 1) return Response.json({ error: 'Unavailable' }, { status: 503 });
    controller.abort();
    signal.throwIfAborted();
  });
  const states = [];
  await historyFor(withRecords(player), { schedule, archive: true }, controller.signal, (s) =>
    states.push(s)
  );
  const last = states.at(-1);
  assert.ok(last.error);
  assert.equal(last.remaining, 1);
  assert.deepEqual(last.log, []);
  await last.more();
  assert.equal(calls, 2);
  assert.ok(states.at(-1).busy);
  await last.more();
  assert.equal(calls, 2);
});
