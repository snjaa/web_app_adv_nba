import { gameDays, seasonFeed } from './game-picker.js';
import { tiltCard } from '../../js/core/cardTilt.js';
import { loader } from '../../js/components/LoadingIndicator.js';
import { element, h } from '../../js/core/runtime.js';
import { brand, button, esc, icon, image, options, portrait } from './broadcast.js';
import { indexGame, period, sides } from './history.js';

import { detail, cache, takeReplay } from './game-feed.js';
const dateLabel = (d, opts) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
const name = (t) => t.name || t.alias;
const quarters = (summary, hide) => {
  if (hide) return '';
  const rows = sides.map((side) => summary?.[side]?.scoring || []);
  if (!rows[0].length || !rows[1].length) return '';
  return (
    '<div class="rs-breakdown">' +
    rows[0]
      .map(
        (r, i) =>
          '<span>' +
          period(i + 1) +
          ' <b>' +
          esc(r.points) +
          ' – ' +
          esc(rows[1][i]?.points) +
          '</b></span>'
      )
      .join('') +
    '</div>'
  );
};
function GameCard({ game, hide, date }) {
  const pair = sides.map((side) => game[side + '_points']);
  return h(
    'article',
    { className: 'rs-game' },
    h('div', { className: 'rs-meta' }, date, h('strong', null, 'Final')),
    sides.map((k, i) => {
      const c = brand(game[k], i);
      return h(
        'div',
        { className: 'rs-row' },
        h('img', { alt: '', src: c.logo }),
        h('strong', null, name(c)),
        !hide && h('b', { className: pair[i] > pair[1 - i] ? 'rs-win' : '' }, pair[i] ?? '—')
      );
    }),
    h(
      'div',
      { className: 'rs-footer' },
      h('div', { className: 'rs-quarter' }),
      h('button', { 'data-watch': game.id }, 'Watch Replay')
    )
  );
}
export function library(root, api) {
  root.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img.tagName !== 'IMG') return;
      if (img.src.includes('/1040x760/')) img.src = img.src.replace('/1040x760/', '/260x190/');
      else img.hidden = true;
    },
    true
  );
  const now = new Date(),
    season = now.getUTCFullYear() - (now.getUTCMonth() < 8 ? 1 : 0);
  const lib = document.createElement('div'),
    studio = document.createElement('div');
  lib.className = 'rs-library';
  studio.className = 'rs-studio';
  studio.hidden = true;
  root.replaceChildren(lib, studio);
  lib.innerHTML = `<div class="rs-library-head"><div><small>COURTSIDE IQ &nbsp; / &nbsp; NBA</small><h2>Replay Library</h2></div>
 <label><input type="checkbox"> Hide scores</label></div>
 <div class="rs-filters">
 <select aria-label="Season">${options(Array.from({ length: season - 2017 }, (_, i) => [season - i, season - i + '–' + String(season - i + 1).slice(-2)]))}</select>
 <select aria-label="Phase">${options([
   ['REG', 'Regular season'],
   ['PST', 'Playoffs'],
   ['PRE', 'Preseason'],
 ])}</select>
 <details><summary>All teams</summary><div></div></details>
 <input type="search" placeholder="Search teams or arenas" aria-label="Search games"></div>
 <div class="rs-results"></div>`;
  const q = (s) => lib.querySelector(s),
    [year, stage] = lib.querySelectorAll('select'),
    hide = q('input'),
    search = q('[type=search]'),
    result = q('.rs-results'),
    menu = q('details');
  let games = [],
    team = '',
    selected = '',
    request,
    studioCleanup,
    generation = 0,
    loaded = false,
    active = false,
    wasY = 0;
  let restore, resume;
  const close = () => {
    if (active) resume = null;
    request?.abort();
    studioCleanup?.();
    studioCleanup = null;
    studio.replaceChildren();
    studio.hidden = true;
    lib.hidden = false;
    if (active) {
      if (!loaded) load();
      else restore?.();
      window.scrollTo({ top: wasY, behavior: 'instant' });
    }
  };
  function fail(host, error, retry) {
    host.replaceChildren();
    const msg = document.createElement('p'),
      button = document.createElement('button');
    msg.textContent = error.message || 'Unable to load this game.';
    button.textContent = 'Retry';
    button.onclick = retry;
    host.append(msg, button);
  }
  async function watch(game) {
    if (!lib.hidden) wasY = scrollY;
    request?.abort();
    const { signal } = (request = new AbortController());
    lib.hidden = true;
    studio.hidden = false;
    studio.replaceChildren();
    const back = document.createElement('button'),
      body = document.createElement('div');
    back.textContent = '← Back to games';
    back.onclick = close;
    body.append(loader('Loading replay…'));
    studio.append(back, body);
    window.scrollTo({ top: 0, behavior: 'instant' });
    try {
      const [pbp, module] = await Promise.all([
        detail(api, 'pbp', game.id, signal),
        import('./studio.js'),
      ]);

      if (signal.aborted) return;
      const summary = await detail(api, 'summary', game.id, signal).catch(() => ({}));
      if (signal.aborted) return;
      resume = game;
      studioCleanup = module.mount(studio, indexGame(pbp, summary, game), hide.checked, close);
    } catch (err) {
      if (!signal.aborted) {
        studio.replaceChildren(back, body);
        fail(body, err, () => watch(game));
      }
    }
  }
  const dateKey = () => 'replay-day:' + year.value + ':' + stage.value;
  let dateSignature;
  function render() {
    request?.abort();
    const { signal } = (request = new AbortController());
    const query = search.value.trim().toLowerCase();
    const days = gameDays(
      games.filter((g) =>
        [g.home?.alias, g.away?.alias, g.home?.name, g.away?.name, g.venue?.name]
          .join(' ')
          .toLowerCase()
          .includes(query)
      ),
      team
    );
    const dates = [...days.keys()];
    if (!dates.length) {
      result.textContent = 'No completed games match these filters.';
      return;
    }
    if (!days.has(selected)) selected = dates[0];
    const matches = days.get(selected),
      feature = matches[0],
      pair = sides.map((side, k) => brand(feature[side], k));
    const date = dateLabel(selected, { month: 'short', day: 'numeric', year: 'numeric' });
    const side = (t) =>
      '<div class="rs-side">' + image(t.logo) + '<strong>' + esc(name(t)) + '</strong></div>';
    // Keep the strip, focus and scroll position across changes of game day.
    const signature = dates.map((d) => d + ':' + days.get(d).length).join(',');
    if (signature !== dateSignature || !q('.rs-datelist')) {
      dateSignature = signature;
      result.innerHTML = `<div class="rs-dates">${button('prev', 'Newer dates')}<div class="rs-datelist">${dates.map((d) => '<button data-date="' + d + '" aria-pressed="' + (selected === d) + '"><small>' + dateLabel(d, { weekday: 'short' }) + '</small><b>' + dateLabel(d, { month: 'short', day: 'numeric' }) + '</b>' + days.get(d).length + ' game' + (days.get(d).length === 1 ? '' : 's') + '</button>').join('')}</div>${button('next', 'Older dates')}<label title="Select date">${icon('calendar')}<input aria-label="Select game date" type="date" min="${dates.at(-1)}" max="${dates[0]}" value="${selected}"></label></div><div class="rs-games"></div>`;
    }
    const strip = q('.rs-datelist');
    const old = strip.querySelector('[aria-pressed=true]');
    if (old?.dataset.date !== selected) {
      old?.setAttribute('aria-pressed', 'false');
      strip.querySelector('[data-date="' + selected + '"]').setAttribute('aria-pressed', 'true');
    }
    q('[type=date]').value = selected;
    try {
      sessionStorage.setItem(dateKey(), selected);
    } catch {
      /* private browsing */
    }
    q('.rs-games').innerHTML = `
 <div class="rs-feature" style="--away:${pair[0].primary};--home:${pair[1].primary}">
 ${side(pair[0], 0)}<div class="rs-match"><small>${esc(year.selectedOptions[0].text)} · ${esc(stage.selectedOptions[0].text)} · Final</small>
 <b>${hide.checked ? 'VS' : sides.map((k) => esc(feature[k + '_points'] ?? '—')).join(' – ')}</b><div class="rs-quarter"></div>
 <span>${date} · ${esc(feature.venue?.name || 'NBA')}</span><button data-watch="${esc(feature.id)}">${icon('play')} Watch Replay</button></div>${side(pair[1], 1)}</div>
 <h3>All games <small>· ${date} ET</small></h3><div class="rs-grid"></div>`;
    q('[type=date]').onchange = (e) => {
      const d = e.target.value;
      if (!d) return;
      selected = dates.find((a) => a <= d) || dates.at(-1);
      render();
    };
    const grid = q('.rs-grid');
    const update = (game, box, data) => {
      box.innerHTML = quarters(data, hide.checked);
      if (game === feature) {
        q('.rs-match .rs-quarter').innerHTML = box.innerHTML;
        lib.querySelectorAll('.rs-side').forEach((node, i) => {
          const leader = (data[sides[i]]?.players || [])
            .filter((p) => p.statistics?.points > 0 && p.reference)
            .sort((a, b) => b.statistics.points - a.statistics.points)[0];
          if (leader && !node.querySelector('.rs-face'))
            node.insertAdjacentHTML('afterbegin', portrait(leader));
        });
      }
    };
    const cards = [];
    restore = () => {
      for (const [game, box] of cards) {
        const stats = cache.get('summary' + game.id);
        if (stats) update(game, box, stats);
      }
    };
    matches.forEach((game, i) => {
      const card = element(GameCard, { game, hide: hide.checked, date }),
        box = card.querySelector('.rs-quarter');
      cards.push([game, box]);
      grid.append(tiltCard(card, brand(game.home, 1).primary));
      const fetchStats = async () => {
        try {
          if (box.textContent === '…') return;
          box.textContent = '…';
          const data = await detail(api, 'summary', game.id, signal);
          if (!signal.aborted) update(game, box, data);
        } catch {
          box.innerHTML = hide.checked ? '' : '<button>Retry quarters</button>';
        }
      };
      box.onclick = (e) => {
        if (e.target.closest('button')) fetchStats();
      };
      if (cache.has('summary' + game.id) || quarters(game, false))
        update(game, box, cache.get('summary' + game.id) || game);
      else if (!i) {
        box.innerHTML = hide.checked ? '' : '<button>Quarter scores</button>';
        const timer = setTimeout(fetchStats, 1050);
        signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
      } else if (!hide.checked) box.innerHTML = '<button>Quarter scores</button>';
    });
    result.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.date && b.dataset.date !== selected) {
        selected = b.dataset.date;
        render();
      }
      if (b.dataset.watch) watch(matches.find((g) => g.id === b.dataset.watch));
      if (b.dataset.act)
        strip.scrollBy({
          left: (b.dataset.act === 'prev' ? -1 : 1) * strip.clientWidth * 0.76,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
    };
  }
  async function load(initial = false) {
    const token = ++generation;
    request?.abort();
    loaded = false;
    games = [];
    menu.open = false;
    search.disabled = hide.disabled = true;
    result.replaceChildren(loader('Loading completed games…'));
    try {
      if (initial) {
        const info = await api({ type: 'availability' }).catch(() => null);
        if (token !== generation) return;
        if (info?.archiveSeason && !info.live) year.value = info.archiveSeason;
      }
      const data = await seasonFeed(api, year.value, stage.value);
      if (token !== generation) return;
      loaded = true;
      games = data;
      selected = '';
      try {
        selected = sessionStorage.getItem(dateKey()) || '';
      } catch {
        /* storage disabled */
      }
      team = '';
      search.value = '';
      search.disabled = hide.disabled = false;
      const teams = new Map();
      for (const game of games)
        for (const k of sides) {
          const c = game[k];
          if (c?.alias) teams.set(c.alias, brand(c, 0));
        }
      menu.querySelector('summary').textContent = 'All teams';
      menu.querySelector('div').innerHTML =
        '<button data-team="">All teams</button>' +
        [...teams.values()]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(
            (c) =>
              '<button data-team="' +
              esc(c.alias) +
              '">' +
              image(c.logo) +
              esc(c.name) +
              '</button>'
          )
          .join('');
      render();
    } catch (err) {
      if (token === generation) fail(result, err, () => load());
    }
  }
  menu.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    team = b.dataset.team;
    menu.querySelector('summary').innerHTML = b.innerHTML;
    menu.open = false;
    render();
  };
  menu.onfocusout = (e) => {
    if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
  };
  lib.onpointerdown = (e) => {
    if (!menu.contains(e.target)) menu.open = false;
  };
  year.onchange = stage.onchange = () => load();
  hide.onchange = render;
  search.oninput = render;
  function route() {
    const visible = root.classList.contains('active');
    if (active === visible) return;
    active = visible;
    if (!active) {
      generation++;
      close();
      return;
    }
    const next = takeReplay();
    if (next) {
      if (year.value !== next.year || stage.value !== next.stage) loaded = false;
      year.value = next.year;
      stage.value = next.stage;
      resume = next.game;
      watch(next.game);
    } else if (resume) watch(resume);
    else if (!loaded) load(true);
    else render();
  }
  new MutationObserver(route).observe(root, { attributes: true, attributeFilter: ['class'] });
  route();
}
