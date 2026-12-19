import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAM_ALIASES, validPreferences } from '../validators/preferences.js';
import {
  teams,
  chooseTheme,
  chooseAppearance,
  appearanceOf,
  preferences,
  selectedTeam,
  contrast,
  generateTheme,
  matchupColors,
} from '../../frontend/js/core/theme.js';
import { preferenceWriter } from '../../frontend/js/core/preference-writer.js';

test('all NBA themes meet foreground, action, boundary and focus contrast targets', () => {
  assert.deepEqual([...teams.keys()].sort(), [...TEAM_ALIASES].sort());
  assert.equal(contrast('#000000', '#ffffff'), 21);
  for (const [alias, team] of teams)
    for (const dark of [true, false]) {
      const colors = generateTheme(team, dark);
      const check = (a, b, min = 4.5) => {
        const ratio = contrast(colors[a] || a, colors[b] || b);
        assert.ok(ratio >= min, [alias, dark, a, b, ratio].join(' '));
      };
      for (const bg of ['background', 'surface', 'surface-elevated', 'surface-hover']) {
        for (const fg of ['text', 'text-muted', 'accent']) check(fg, bg);
        for (const fg of ['border-hover', 'focus']) check(fg, bg, 3);
      }
      for (const bg of ['button', 'button-hover', 'button-active']) check('on-button', bg);
      for (const bg of ['navigation', 'footer']) {
        check('#ffffff', bg);
        check('highlight', bg);
      }
      check('text-on-primary', 'primary');
      check('text-on-secondary', 'secondary');
      check('on-highlight', 'highlight');
    }
});

test('legacy settings keep inactive teams dormant and preserve both favorite lists', () => {
  const p = { id: '12345678-1234-1234-1234-123456789abc', name: 'A', reference: '1', alias: '' };
  const original = { theme: 'dark', themeTeam: 'BOS', players: [p], teams: [p] };
  assert.equal(selectedTeam(preferences(original)), null);
  const old = preferences({ ...original, theme: 'team' });
  assert.equal(appearanceOf(old), 'light');
  assert.equal(selectedTeam(old).alias, 'BOS');
  const next = chooseAppearance(chooseTheme(original, 'GSW'), 'system');
  assert.equal(appearanceOf(next), 'system');
  assert.equal(selectedTeam(next).alias, 'GSW');
  assert.deepEqual(chooseTheme(next, ''), { ...original, theme: 'system', themeTeam: 'GSW' });
  assert.ok(validPreferences(next));
  assert.equal(validPreferences({ ...next, appearance: 'invalid' }), false);
});

test('writes coalesce, serialize, skip duplicates and roll back to the last saved snapshot', async () => {
  const initial = preferences(),
    a = chooseTheme(initial, 'LAL'),
    b = chooseTheme(initial, 'CHI'),
    c = chooseAppearance(b, 'dark');
  const calls = [],
    events = [],
    pending = [];
  const writer = preferenceWriter(
    initial,
    (p) =>
      new Promise((resolve, reject) => {
        calls.push(p);
        pending.push({ resolve, reject });
      }),
    (p, s) => events.push([p, s])
  );
  writer.update(initial);
  writer.update(b);
  writer.update(a);
  const first = writer.flush();
  writer.update(b);
  writer.update(c);
  writer.update(c);
  assert.deepEqual(calls, [a]);
  pending[0].resolve();
  await first;
  assert.deepEqual(calls, [a, c]);
  assert.deepEqual(events.at(-1), [c, 'pending']);
  pending[1].reject();
  await Promise.resolve();
  assert.deepEqual(events.at(-1), [a, 'error']);
  writer.update(a);
  await writer.flush();
  assert.equal(calls.length, 2);
});

test('same-color opponents use distinct, stable comparison colors on swap', () => {
  const sides = ['CHI', 'TOR'].map((id) => ({ id, alias: id, color: teams.get(id).primary }));
  matchupColors(sides);
  assert.notEqual(sides[0].color, sides[1].color);
  const swapped = ['TOR', 'CHI'].map((id) => ({ id, alias: id, color: teams.get(id).primary }));
  matchupColors(swapped);
  assert.deepEqual(swapped.reverse(), sides);
});

test('interrupted writes are single-use, scoped to one account and expire', async (t) => {
  const { rememberPending, takePending } =
    await import('../../frontend/js/core/preference-writer.js');
  const data = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      setItem: (k, v) => data.set(k, v),
      getItem: (k) => data.get(k) ?? null,
      removeItem: (k) => data.delete(k),
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
  });
  const owner = { email: 'one@example.test' },
    next = chooseTheme(preferences(), 'BOS');
  rememberPending(owner, next);
  assert.equal(takePending({ email: 'two@example.test' }), undefined);
  rememberPending(owner, next);
  assert.deepEqual(takePending(owner), next);
  assert.equal(takePending(owner), undefined);
  rememberPending(owner, next);
  t.mock.method(Date, 'now', () => Number.MAX_SAFE_INTEGER);
  assert.equal(takePending(owner), undefined);
});
