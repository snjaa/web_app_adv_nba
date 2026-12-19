import test from 'node:test';
import assert from 'node:assert/strict';
import { teams, initialPreferences, contrast } from '../../frontend/js/core/theme.js';
import { courtColors } from '../../frontend/pages/auth/AuthVisual.js';

test('the auth basketball and lettering contrast with every court in both appearances', () => {
  const standard = { alias: '', primary: '#5131ce', secondary: '#d8f563' };
  for (const { alias, primary, secondary } of [standard, ...teams.values()]) {
    for (const dark of [false, true]) {
      const { panel, accent, seam } = courtColors(alias, primary, secondary, dark);
      assert.ok(contrast(panel, '#ffffff') >= 5, alias);
      assert.ok(contrast(panel, accent) >= 3.7, alias);
      assert.ok(contrast(seam, accent) >= 3, alias);
    }
  }
});

test('signed-out appearance does not replace guest favorites or signed-in settings', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => storage.get(key) ?? null },
  });
  assert.equal(initialPreferences({}).theme, 'light');
  storage.set('court-guest', JSON.stringify({ theme: 'dark', teams: ['DAL'] }));
  storage.set(
    'court-appearance',
    JSON.stringify({
      theme: 'team',
      themeTeam: 'BOS',
      appearance: 'system',
      teams: ['CHI'],
      players: ['private'],
    })
  );
  assert.deepEqual(initialPreferences({}), {
    theme: 'team',
    themeTeam: 'BOS',
    appearance: 'system',
    teams: ['DAL'],
    players: [],
  });
  const signed = initialPreferences({ user: {}, preferences: { theme: 'team', themeTeam: 'LAL' } });
  assert.equal(signed.themeTeam, 'LAL');
  assert.deepEqual(signed.teams, []);
  storage.set('court-appearance', '{');
  assert.equal(initialPreferences({}).theme, 'dark');
});
