import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, generateTheme, contrast } from '../../frontend/js/core/theme.js';
import { request } from '../../frontend/js/services/api.js';

test('dribble seams contrast with all 30 team colors on both surfaces', () => {
  assert.equal(teams.size, 30);
  for (const [alias, team] of teams)
    for (const dark of [false, true]) {
      const theme = generateTheme(team, dark);
      assert.equal(theme.primary, team.primary);
      assert.ok(contrast(theme.primary, theme['loader-seam']) >= 3.4, alias);
      assert.ok(
        Math.max(
          contrast(theme.primary, theme.surface),
          contrast(theme['loader-edge'], theme.surface)
        ) >= 3,
        alias
      );
      if (alias === 'BOS') assert.equal(theme['loader-seam'], '#ffffff');
    }
});

test('the request deadline preserves caller cancellation and HTTP errors', async (t) => {
  const controller = new AbortController();
  controller.abort();
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    signal.throwIfAborted();
    return Response.json({ error: 'Try again' }, { status: 503 });
  });
  await assert.rejects(request('/api/test', undefined, { signal: controller.signal }), {
    name: 'AbortError',
  });
  await assert.rejects(request('/api/test'), /Try again/);
});
