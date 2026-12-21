import test from 'node:test';
import assert from 'node:assert/strict';
import { recentPerformances } from '../services/recent-performances.js';

test('uses the last three distinct finals and ranks players by the full box score', async (t) => {
  const game = (id, date, final = true) => ({
    id,
    date,
    status: { type: { completed: final, name: final ? 'STATUS_FINAL' : 'STATUS_IN_PROGRESS' } },
  });
  const older = game('12', '2026-06-12T23:00Z');
  const newest = game('13', '2026-06-13T01:00Z');
  const boards = {
    20260901: { events: [], leagues: [{ calendar: ['2026-06-12', '2026-06-10'] }] },
    20260612: {
      events: [older, newest, older, game('20', '2026-06-13T02:00Z', false)],
      leagues: [{ calendar: ['2026-06-10'] }],
    },
    20260610: { events: [game('10', '2026-06-10T23:00Z'), game('11', '2026-06-11T01:00Z')] },
  };
  const athlete = (name, stats, didNotPlay = false) => ({
    athlete: { displayName: name },
    stats,
    didNotPlay,
  });
  const boxscore = {
    players: [
      {
        team: { displayName: 'Home', abbreviation: 'BOS' },
        statistics: [
          {
            labels: ['REB', 'PTS', 'AST', '3PT', 'FG'],
            athletes: [
              athlete('Top scorer', ['1', '27', '0', '0-2']),
              athlete('All rounder', ['12', '22', '8', '5-7', '8-12']),
              athlete('Inactive', ['20', '50', '15', '6-6'], true),
            ],
          },
        ],
      },
    ],
  };
  const summaries = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const params = new URL(url).searchParams;
    if (params.has('dates')) return Response.json(boards[params.get('dates')]);
    summaries.push(params.get('event'));
    return params.get('event') === '12'
      ? new Response(null, { status: 503 })
      : Response.json({ boxscore });
  });
  const { games } = await recentPerformances(new Date('2026-09-01T20:00Z'));
  assert.deepEqual(
    games.map((g) => g.id),
    ['13', '12', '11']
  );
  assert.deepEqual(summaries, ['13', '12', '11']);
  assert.equal(games[1].player, null);
  assert.equal(games[0].player.name, 'All rounder');
  assert.equal(games[0].player.alias, 'BOS');
  assert.equal(games[0].player.stats.FG, '8-12');
  assert.equal(games[0].player.stats['3PM'], 5);
});
