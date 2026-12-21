import test from 'node:test';
import assert from 'node:assert/strict';
import { tomorrowGames } from '../../frontend/js/core/game-time.js';

for (const [zone, now, first, end] of [
  ['Asia/Ulaanbaatar', '2026-12-31T15:59Z', '2026-12-31T16:00Z', '2027-01-01T16:00Z'],
  ['America/New_York', '2026-03-07T15:00Z', '2026-03-08T05:00Z', '2026-03-09T04:00Z'],
  ['America/New_York', '2026-10-31T15:00Z', '2026-11-01T04:00Z', '2026-11-02T05:00Z'],
  ['Pacific/Auckland', '2028-02-28T02:00Z', '2028-02-28T11:00Z', '2028-02-29T11:00Z'],
]) {
  test(`Upcoming games includes only tomorrow in ${zone} on ${now}`, (t) => {
    const previous = process.env.TZ;
    t.after(() => {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    });
    process.env.TZ = zone;
    const games = [
      Date.parse(first) - 1,
      Date.parse(first),
      Date.parse(end) - 1,
      Date.parse(end),
    ].map((ms) => ({ scheduled: new Date(ms).toISOString() }));
    const today = new Date(now);
    assert.deepEqual(tomorrowGames(games, today), games.slice(1, 3));
    assert.deepEqual(tomorrowGames([games[0], games[3], { scheduled: 'invalid' }], today), []);
    assert.equal(games.length, 4);
  });
}
