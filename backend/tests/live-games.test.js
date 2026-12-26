import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stateOf,
  active,
  playable,
  ordered,
  choose,
  mergeGame,
  restoreTime,
  broadcastGame,
  quarter,
  clockOf,
} from '../../frontend/pages/live-replay/live-model.js';
import { indexGame, matches, filters } from '../../frontend/pages/live-replay/history.js';
import { gameDate } from '../../frontend/pages/live-replay/game-picker.js';
const away = { id: 'a' },
  home = { id: 'b' };
const game = (id, status, hour = 1) => ({
  id,
  status,
  scheduled: '2026-12-26T0' + hour + ':00:00Z',
  away,
  home,
});
test('Only confirmed playing statuses can go live and final games never reopen', () => {
  for (const status of ['closed', 'completed', 'final', 'complete']) {
    const g = game('1', status);
    assert.equal(stateOf(g), 'Final');
    assert.ok(playable(stateOf(g)));
    assert.equal(mergeGame(g, game('1', 'inprogress')), g);
  }
  for (const status of [
    'cancelled',
    'canceled',
    'postponed',
    'unknown',
    'delayed',
    'scheduled',
    'created',
  ])
    assert.ok(!playable(stateOf({ status })));
  assert.ok(active(stateOf({ status: 'halftime' })));
  assert.equal(clockOf({ quarter: 6, clock: '03:12' }), '2OT · 03:12');
  assert.equal(quarter(5), 'OT');
  assert.equal(quarter(9), '5OT');
});
test('Live, break, scheduled, final order with a useful Eastern game-day default', () => {
  const games = ['closed', 'complete', 'created', 'halftime', 'inprogress'].map((status, i) =>
    game(i + 1, status, i)
  );
  assert.equal(gameDate(games[0].scheduled), '2026-12-25');
  assert.deepEqual(
    ordered(games).map((g) => g.id),
    [5, 4, 3, 1, 2]
  );
  for (let i = 5; i > 0; i--) assert.equal(choose(games.slice(0, i), '2026-12-25').id, i);
  assert.equal(choose([]), undefined);
});
const shot = {
  id: 'shot',
  sequence: 2,
  clock: '11:30',
  event_type: 'twopointmade',
  away_points: 2,
  home_points: 0,
  statistics: [{ player: { id: 'a1' }, team: away, type: 'fieldgoal', made: true }],
};
const feed = (events, deleted_events = []) =>
  indexGame({ away, home, periods: [{ number: 1, events }], deleted_events });
test('A corrected full snapshot replaces events, preserves the review anchor and never counts a basket twice', () => {
  const stop = { id: 'stop', clock: '11:30', event_type: 'timeout', sequence: 1 };
  const next = { id: 'next', clock: '11:10', event_type: 'injury', sequence: 3 };
  const first = feed([next, shot]);
  const reviewed = first.at(shotTime(first) + 1);
  const edited = feed([
    next,
    stop,
    { ...shot, updated: '2026-12-12' },
    { ...shot, updated: '2026-12-10', away_points: 3 },
  ]);
  assert.equal(edited.events.length, 3);
  const now = edited.at(restoreTime(reviewed, edited));
  assert.equal(now.e.id, shot.id);
  assert.equal(now.left, reviewed.left);
  assert.equal(now.rows.get('a1').pts, 2);
  assert.ok(matches(edited.events.at(-1), filters.indexOf('Injuries')));
  const deleted = feed([stop, shot], [shot.id]);
  assert.equal(restoreTime(reviewed, deleted), deleted.total);
  assert.equal(deleted.at(deleted.total).totals[0].pts, 0);
  function shotTime(g) {
    return g.events.find((e) => e.id === 'shot').t;
  }
});
test('Score updates use the displayed event and the official total on completion', () => {
  const g = game('g', 'inprogress');
  const indexed = feed([shot]);
  const live = broadcastGame(g, { status: 'inprogress' }, indexed);
  assert.equal(live.away_points, 2);
  assert.equal(live.clock, '11:30');
  const final = broadcastGame(
    live,
    { status: 'closed', away: { points: 100 }, home: { points: 96 } },
    indexed
  );
  assert.equal(final.away_points, 100);
  assert.equal(final.home_points, 96);
  assert.equal(stateOf(final), 'Final');
});

test('An abandoned schedule cannot replace or invalidate the current request', async () => {
  const { seasonFeed } = await import('../../frontend/pages/live-replay/game-picker.js');
  const first = new AbortController();
  let fail;
  const abandoned = seasonFeed(
    () =>
      new Promise((_, reject) => {
        fail = reject;
      }),
    2025,
    'REG',
    first.signal
  );
  first.abort();
  let calls = 0;
  const api = async () => {
    calls++;
    return { data: { games: [game('actual', 'closed')] } };
  };
  const next = seasonFeed(api, 2025, 'REG');
  fail(Error('aborted'));
  await assert.rejects(abandoned, /aborted/);
  assert.equal((await next)[0].id, 'actual');
  assert.equal((await seasonFeed(api, 2025, 'REG'))[0].id, 'actual');
  assert.equal(calls, 1);
});

test('A completed feed can be replayed from cache while live data stays refreshable', async () => {
  const { cache, detail } = await import('../../frontend/pages/live-replay/game-feed.js');
  const signal = new AbortController().signal;
  const data = { id: 'abc', periods: [{ events: [shot] }] };
  let calls = 0;
  const api = async () => ({ data: { ...data, status: ++calls === 1 ? 'inprogress' : 'closed' } });
  await detail(api, 'pbp', 'abc', signal);
  assert.ok(!cache.has('pbpabc'));
  await detail(api, 'pbp', 'abc', signal);
  assert.equal((await detail(api, 'pbp', 'abc', signal)).status, 'closed');
  assert.equal(calls, 2);
  cache.clear();
});
