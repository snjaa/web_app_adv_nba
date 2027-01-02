import { h, useMemo } from '../../js/core/runtime.js';
import { featuredPlayers } from '../../js/core/featuredPlayers.js';
import { teams, mix, readable } from '../../js/core/theme.js';
import { icon } from '../../js/components/NavigationIcon.js';
import { createStore } from '../../js/core/store.js';
import { routeStore } from '../../js/core/router.js';
import { queueReplay, queueLive } from '../live-replay/game-feed.js';
import { stateOf } from '../live-replay/live-model.js';
import { alias } from './following-model.js';

const cutouts = new Map(Object.values(featuredPlayers).map((p) => [p.id, p.heroImage]));
export const manager = createStore(null);
// The account refresh can remount the manager after the first frame.
routeStore.subscribe(() => {
  if (routeStore.get() !== 'account') manager.set(null);
});
export function manage(kind = 'players', add = false) {
  manager.set({ kind, add });
  window.navigate('account');
}
export function gameLink(game) {
  const { year, stage } = CourtData.snapshot();
  const replay = stateOf(game) === 'Final';
  if (replay) queueReplay(game, year, stage);
  else queueLive(game, year, stage);
  window.navigate(replay ? 'replays' : 'live');
  window.scrollTo(0, 0);
}
export const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
export const diff = (n) => (Number.isFinite(n) ? (n > 0 ? '+' : '') + fmt(n) : '—');
export const pct = (n) => (Number.isFinite(n) ? fmt(n) + '%' : '—');
export const date = (g, clock = false) =>
  new Date(g.scheduled).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(clock && g.status !== 'time_tbd' ? { hour: 'numeric', minute: '2-digit' } : {}),
  }) + (g.status === 'time_tbd' ? ' · TBD' : '');
export const div = (cls, ...children) => h('div', { className: cls }, ...children);
export const button = (label, onClick, cls = 'fy-link', props = {}) =>
  h('button', { type: 'button', className: cls, onClick, ...props }, label);
export const glyph = (name) => h(Glyph, { name });
function Glyph({ name }) {
  return useMemo(() => icon(name), [name]);
}
export function tabs(items, index, select, title) {
  return h(
    'div',
    { className: 'fy-tabs', 'aria-label': title },
    items.map(([text, img], i) =>
      button([glyph(img), text], () => select(i), '', { 'aria-pressed': i === index })
    )
  );
}
export function colors(t) {
  const { primary, secondary } = teams.get(t?.alias) || {
    primary: '#43309d',
    secondary: '#c3e671',
  };
  return {
    '--club': primary,
    '--trim': secondary,
    '--deep': mix(primary, '#06091d', 0.53),
    '--kit': readable(primary, '#ffffff', 5),
    '--tint': readable(primary, '#202336', 5),
  };
}
export function logo(t, cls = 'fy-logo') {
  const fallback = teams.get(t?.alias)?.logo;
  const src =
    cls === 'score-logo' && /^\d+$/.test(t?.reference)
      ? 'https://cdn.nba.com/logos/nba/' + t.reference + '/primary/L/logo.svg'
      : fallback;
  return h(
    'span',
    { className: cls, 'aria-hidden': true },
    h('span', null, alias(t).slice(0, 3)),
    src &&
      h('img', {
        key: src,
        src,
        alt: '',
        loading: 'lazy',
        onLoad: cls === 'score-logo' ? (e) => e.target.classList.add('card-loaded') : null,
        onError: (e) => {
          if (fallback && e.target.src !== fallback) e.target.src = fallback;
          else e.target.hidden = true;
        },
      })
  );
}
export function face(p, hero = false) {
  const cdn = /^\d+$/.test(p.reference || '')
    ? 'https://cdn.nba.com/headshots/nba/latest/' +
      (hero ? '1040x760' : '260x190') +
      '/' +
      p.reference +
      '.png'
    : '';
  const src = cutouts.get(p.id) || cdn;
  return h(
    'span',
    { className: hero ? 'fy-photo' : 'fy-face', 'aria-hidden': true },
    h(
      'span',
      null,
      p.name
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
    ),
    src &&
      h('img', {
        key: src,
        src,
        loading: 'lazy',
        alt: '',
        onError: (e) => {
          const img = e.target;
          if (cdn && !img.src.includes('cdn.nba.com/')) img.src = cdn;
          else if (img.src.includes('1040x760')) img.src = img.src.replace('1040x760', '260x190');
          else img.hidden = true;
        },
      })
  );
}
export const bio = (p) =>
  [alias(p.club), p.position, p.jersey != null && p.jersey !== '' ? '#' + p.jersey : '']
    .filter(Boolean)
    .join(' · ');
export const record = (x) =>
  [
    Number.isFinite(x.stats.wins) && Number.isFinite(x.stats.losses)
      ? x.stats.wins + '–' + x.stats.losses
      : null,
    [x.stats.rank ? '#' + x.stats.rank : '', x.record?.conference?.split(' ')[0]]
      .filter(Boolean)
      .join(' '),
  ]
    .filter(Boolean)
    .join(' · ');
export function flag(x, kind, field) {
  const pin = field === 'pinned',
    on = !!x[field],
    title = pin
      ? on
        ? 'Unpin from Home'
        : 'Pin to Home'
      : on
        ? 'Remove game priority'
        : 'Prioritize games in Your watchlist';
  return button(
    glyph(pin ? 'tack' : 'bell'),
    () => CourtPersonal.flag(kind, x.id, field),
    'fy-icon fy-' + field,
    { title, 'aria-label': title + ' · ' + x.name, 'aria-pressed': on }
  );
}
export function follow(x, kind, on) {
  return button(
    [glyph(on ? 'check' : 'plus'), h('span', null, on ? 'Following' : 'Follow')],
    () =>
      CourtPersonal.toggle(
        {
          id: x.id,
          full_name: x.name,
          reference: x.reference,
          alias: kind === 'teams' ? x.club?.alias : '',
        },
        kind
      ),
    'fy-follow',
    {
      'aria-pressed': on,
      'aria-label': (on ? 'Unfollow ' : 'Follow ') + x.name,
      title: on ? 'Unfollow' : 'Follow',
    }
  );
}
export function identity(x, player = true) {
  return button(
    [
      player ? face(x) : logo(x.club),
      h(
        'span',
        null,
        h('strong', null, x.name),
        h(
          'small',
          null,
          player && x.club && logo(x.club),
          player ? bio(x) : [alias(x.club), record(x)].filter(Boolean).join(' · ')
        )
      ),
    ],
    () => (player ? CourtData.showPlayer(x.id) : CourtData.showTeam(x.id)),
    'fy-id'
  );
}
export function empty(title, body, action) {
  return div(
    'fy-empty',
    glyph('arena'),
    div('', h('h3', null, title), body && h('p', null, body)),
    action
  );
}
export function metrics(items, cls = '') {
  return div(
    'fy-metrics ' + cls,
    items.map(([label, value]) =>
      h('span', null, h('small', null, label), h('strong', { key: String(value) }, value ?? '—'))
    )
  );
}
