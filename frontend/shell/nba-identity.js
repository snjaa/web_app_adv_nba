import { teams } from '../js/core/theme.js';
export let NBAIdentity;
(() => {
  'use strict';
  const records = new Map();
  function register(p, kind = 'player') {
    if (p?.id) records.set(p.id, { ...records.get(p.id), ...p, kind });
    return p;
  }
  function resolve(p) {
    return typeof p === 'string' ? records.get(p) : { ...records.get(p?.id), ...p };
  }
  function avatar(value, kind = 'player', large = false) {
    const p = resolve(value) || {},
      wrap = document.createElement('span');
    wrap.className =
      'nba-avatar ' + (kind === 'team' ? 'is-team ' : '') + (large ? 'is-large' : '');
    const name =
      p.full_name ||
      [p.market, p.name].filter(Boolean).join(' ') ||
      [p.first_name, p.last_name].filter(Boolean).join(' ') ||
      'NBA';
    wrap.textContent =
      kind === 'team'
        ? p.alias || 'NBA'
        : name
            .split(' ')
            .map((x) => x[0])
            .slice(0, 2)
            .join('');
    wrap.setAttribute('aria-hidden', 'true');
    if (/^\d+$/.test(String(p.reference || ''))) {
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.src =
        kind === 'team'
          ? `https://cdn.nba.com/logos/nba/${p.reference}/primary/L/logo.svg`
          : `https://cdn.nba.com/headshots/nba/latest/260x190/${p.reference}.png`;
      img.onerror = () => {
        const fallback = kind === 'team' && teams.get(p.alias)?.logo;
        if (fallback && img.src !== fallback) img.src = fallback;
        else img.remove();
      };
      wrap.append(img);
    }
    return wrap;
  }
  function label(p, kind = 'player', text) {
    const n = document.createElement('span');
    n.className = 'nba-identity';
    const r = resolve(p) || {};
    n.append(
      document.createTextNode(
        text ||
          r.full_name ||
          [r.market, r.name].filter(Boolean).join(' ') ||
          [r.first_name, r.last_name].filter(Boolean).join(' ') ||
          'NBA'
      ),
      avatar(p, kind)
    );
    return n;
  }
  window.NBAIdentity = NBAIdentity = { register, resolve, avatar, label };
})();
