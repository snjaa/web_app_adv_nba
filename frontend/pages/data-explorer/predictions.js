import { project, seasonAverages } from './projection-model.js';
import { animatedTabs } from '../../js/components/AnimatedTabs.js';
import { icon } from '../../js/components/NavigationIcon.js';
import { num, leagueProfile, comparison } from './projection-stats.js';
import { historyFor } from './projection-history.js';
import { predict, prepare } from './projection-engine.js';
import {
  fmt,
  delta,
  tone,
  count,
  chartStats,
  trendStats,
  groups,
  box,
  keyStats,
  tooltips,
} from './projection-ui.js';
import { breakdown, gauge, odds, trend } from './projection-charts.js';
import { court } from './projection-court.js';
import { settingsPanel } from './projection-settings.js';
import { createRoot, h } from '../../js/core/runtime.js';
import { PlayerSearch } from '../../js/components/PlayerSearch.js';
import { featuredPlayers } from '../../js/core/featuredPlayers.js';
import { NBAIdentity } from '../../shell/nba-identity.js';
import { loader, watchPortrait } from '../../js/components/LoadingIndicator.js';

const portraits = new Map(Object.values(featuredPlayers).map((p) => [p.id, p]));
function pop(node) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    node.animate(
      [
        { opacity: 0.32, translate: '0 6px' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 350, easing: 'ease-out' }
    );
}
function portrait(host, player, name, team) {
  const fallback = NBAIdentity.avatar(team, 'team');
  fallback.classList.add('pj-fallback');
  fallback.dataset.number = player.jersey_number ?? '';
  const featured = portraits.get(player.id);
  const sources = [featured?.heroImage];
  if (/^\d+$/.test(String(player.reference || ''))) {
    for (const size of ['1040x760', '260x190'])
      sources.push(
        'https://cdn.nba.com/headshots/nba/latest/' + size + '/' + player.reference + '.png'
      );
  }
  const urls = sources.filter(Boolean);
  const image = new Image();
  image.alt = name;
  image.fetchPriority = 'high';
  image.referrerPolicy = 'no-referrer';
  image.onload = () => {
    if (image.isConnected) {
      fallback.remove();
      pop(image);
    }
  };
  image.onerror = () => {
    if (!image.isConnected) return;
    if (urls.length) image.src = urls.shift();
    else image.remove();
  };
  host.replaceChildren(fallback);
  if (urls.length) {
    image.src = urls.shift();
    host.append(image);
    return watchPortrait(host, image);
  }
}
// Keep the mounted search, season controls and chart focus while directory feeds arrive.
export function createPredictions(root, seasonControls) {
  root.innerHTML = /* HTML */ `<div class="line sectionhead">
      <div>
        <div class="eyebrow">
          Predictions &nbsp; / &nbsp; <label></label> &nbsp; · &nbsp; <label></label>
        </div>
        <h1>Player projections</h1>
      </div>
      <span class="sample"></span>
    </div>
    <div role="status" class="projection-status"></div>
    <div class="projection-content" hidden>
      <section class="hero">
        <svg
          class="court"
          viewBox="0 0 900 640"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <circle cx="450" cy="320" r="184" />
          <circle cx="450" cy="320" r="213" />
          <path d="M0 320H900M450 0V640M126 0V640M774 0V640" />
          <circle cx="450" cy="320" r="65" />
        </svg>
        <div class="bio">
          <div class="entry">
            <span class="badge" data-field="abbr"></span><span data-field="info"></span>
          </div>
          <h2 class="name" data-field="name"><span class="lines"></span></h2>
          <div class="filters">
            <div class="player-search"></div>
            <label class="menu"
              >vs <span data-field="logo"></span><strong data-field="vs"></strong
              ><span class="down"></span
              ><select data-field="opp" aria-label="Opponent"></select
            ></label>
          </div>
        </div>
        <div class="art">
          <b data-field="jersey" aria-hidden="true"></b><span data-field="portrait"></span>
        </div>
        <div class="out" aria-live="polite">
          <div class="label" data-field="headline">Projected points</div>
          <div class="big" data-field="score"></div>
          <div class="trend"><b data-field="delta"></b><span data-field="season"></span></div>
          <div class="pj-range"></div>
        </div>
      </section>
      <div class="pj-row pj-nav">
        <nav class="pj-period"></nav>
        <button class="pj-control pj-settings" aria-label="Game settings">
          <svg
            class="iq-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9" />
            <circle cx="9" cy="6" r="2" />
            <circle cx="15" cy="12" r="2" />
            <circle cx="10" cy="18" r="2" /></svg
          ><span>Game settings</span>
        </button>
      </div>
      <div class="pj-card pj-key"></div>
      <div class="pj-grid">
        <article class="pj-card">
          <div class="pj-row">
            <h2><i data-icon="standings"></i>Quarter breakdown</h2>
            <select aria-label="Chart metric" class="pj-metric"></select>
          </div>
          <div class="pj-legend"><span>Projected</span><span class="past"></span></div>
          <div class="pj-bars"></div>
          <p class="pj-insight"></p>
        </article>
        <article class="pj-card pj-load">
          <div class="pj-row">
            <h2><i data-icon="live"></i>Fatigue estimate</h2>
            <button
              class="pj-info"
              aria-label="About workload"
              data-help="Estimated workload from game statistics. It does not measure health or injury risk. Missing inputs are omitted."
            >
              i
            </button>
          </div>
          <div class="pj-gauge"></div>
          <div class="pj-work"></div>
          <p class="pj-quality"></p>
        </article>
      </div>
      <div class="pj-grid">
        <article class="pj-card">
          <div class="pj-row">
            <h2><i data-icon="table"></i>Projected box score</h2>
            <small class="pj-when"></small>
          </div>
          <nav class="pj-cats"></nav>
          <table>
            <thead>
              <tr>
                <th>Stat</th>
                <th>Season</th>
                <th>Projected</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
          <p class="pj-reference"></p>
        </article>
        <article class="pj-card">
          <div class="pj-row">
            <h2><i data-icon="target"></i>Shot profile</h2>
            <select class="pj-mode" aria-label="Shot profile">
              <option value="pct">Shooting %</option>
              <option value="attempts">Attempts</option>
              <option value="expected">Expected points</option>
            </select>
          </div>
          <div class="pj-court"></div>
          <div class="pj-row pj-odds-head">
            <h3>Three-point probability</h3>
            <small class="pj-when"></small>
          </div>
          <div class="pj-odds"></div>
        </article>
      </div>
      <div class="pj-grid">
        <article class="pj-card pj-recent">
          <div class="pj-row">
            <h2><i data-icon="predict"></i>Recent performance</h2>
            <small class="pj-when"></small>
          </div>
          <div class="pj-row pj-pickers">
            <select aria-label="Recent statistic" class="pj-stat"></select
            ><select aria-label="Game range" class="pj-limit"></select>
          </div>
          <div class="pj-legend">
            <span>Recorded</span><span class="rolling">5-game avg</span
            ><span class="dashed">Reference</span><span class="next">Projection</span>
          </div>
          <div class="pj-line"></div>
          <div class="pj-row pj-source" role="status">
            <p></p>
            <button class="pj-control"></button>
          </div>
        </article>
        <article class="pj-card">
          <div class="pj-row">
            <h2><i data-icon="compare"></i>Matchup impact</h2>
            <strong class="pj-factor"></strong>
          </div>
          <p class="pj-why"></p>
          <div class="pj-rail" role="group" aria-label="Change opponent by points allowed"></div>
          <div class="pj-row pj-hints"><span>Fewest</span><b></b><span>Most</span></div>
          <div class="pj-versus"></div>
          <p class="pj-vs"></p>
        </article>
      </div>
      <details class="pj-card pj-method">
        <summary>How is this calculated?</summary>
        <div>
          <p>
            <b>Rotation and production</b><span class="pj-weight"></span> The starting rotation
            prior uses 10 / 8 / 10 / 8 minute weights for starters and 4 / 6 / 4 / 6 for reserves.
            Recorded rotations receive more weight as the sample grows (eight-game prior). Quarter
            rates shrink toward the overall rate with 120 prior minutes. Season totals can include
            overtime. Recorded splits and forecasts use regulation only.
          </p>
          <p>
            <b>Matchup and role</b><span class="pj-legacy"></span> Attempts and accuracy are modeled
            separately. Relative opponent rates are capped at ±20% before shrinkage toward league
            rates with ten prior games. Missing sample sizes use half weight. Paint defense
            influences two-point accuracy, perimeter defense influences threes. Scoring falls back
            to points allowed when possession data is missing. Pace scales volume. Usage scales
            shooting and turnovers.
          </p>
          <p>
            <b>Workload estimate</b>1.5 per minute played, 0.35 per recent minute above 24, 3 per
            game in seven days, 12 for consecutive days, 0.4 per pace unit above 100 and 0.3 per
            usage point above 20. Subtract 3 per rest day up to three and 0.45 per bench minute.
            Missing factors are skipped. Low is below 40, moderate below 70. This estimates workload
            only. No automatic fatigue penalty is applied.
          </p>
          <p>
            <b>History and context</b>Same venue, opponent and similar rest samples each pull
            per-minute rates toward their own average, weighted by 0.3 × games / (games + 6). Rest
            affects production only with comparable games. Comments and trends use loaded games.
            Shot mix uses recorded locations with at least ten shots per distance group, otherwise
            broader season totals.
          </p>
          <p>
            <b>Probabilities and percentages</b>Three-point attempts mix the nearest two integer
            volumes to preserve their mean. A binomial model assumes independent shots at the
            projected make rate. Percentages use total makes divided by attempts. Changes in rates
            are percentage points (pp). An em dash indicates unavailable data or an undefined ratio.
          </p>
          <p>
            <b>Reliability and validation</b><span class="pj-test"></span> Walk-forward checks use
            only previous logged games, without current matchup context. Illustrative ranges add the
            10th and 90th percentiles of at least 12 past errors. Sparse, unstable or incomplete
            samples limit reliability. Injuries and future substitutions are unknown.
          </p>
        </div>
      </details>
      <dialog class="pj-dialog" aria-labelledby="pj-title"></dialog>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const f = Object.fromEntries(
    [...root.querySelectorAll('[data-field]')].map((n) => [n.dataset.field, n])
  );
  const content = $('.projection-content'),
    status = $('.projection-status'),
    search = createRoot($('.player-search'));
  const hideTip = tooltips(root);
  const periods = ['Full Game', 'Q1', 'Q2', 'Q3', 'Q4'];
  let data,
    league,
    playerId,
    opponentId,
    source,
    model,
    previousPlayer,
    stopPortrait,
    controller,
    season,
    options;
  let history = { log: [], rest: null },
    period = 0,
    category = 'Shooting',
    custom = {};
  const current = () => (period ? model.quarters[period - 1] : model.full);
  const ref = () => (period ? model.reference[period - 1] : model.base);
  const simulate = (id, settings) => predict(source, league, id, settings);
  const dialog = $('.pj-dialog');
  const labels = ['3PT made', 'Rebounds', 'Assists', 'Field goal %', 'Minutes', 'Turnovers'];
  $('.pj-key').innerHTML = labels
    .map(
      (label, i) =>
        '<div><span><i data-icon="' +
        ['target', 'inbox', 'users', 'arena', 'clock', 'replays'][i] +
        '"></i>' +
        label +
        '</span><strong></strong><small></small></div>'
    )
    .join('');
  for (const i of root.querySelectorAll('[data-icon]')) i.replaceWith(icon(i.dataset.icon));
  function tabs(selector, label, choices, action) {
    const nav = $(selector);
    choices.forEach((title, i) => {
      const b = document.createElement('button');
      b.textContent = title;
      b.setAttribute('aria-pressed', i === 0);
      if (title === 'Full Game') b.prepend(icon('arena'));
      b.onclick = () => {
        if (b.getAttribute('aria-pressed') !== 'true') action(i);
      };
      nav.append(b);
    });
    animatedTabs(nav, { label, duration: 250, icons: {} });
  }
  function chooseQuarter(q) {
    if (period === q) return;
    period = q;
    render();
    pop($('.pj-key'));
  }
  tabs('.pj-period', 'Projection period', periods, chooseQuarter);
  tabs('.pj-cats', 'Box score categories', Object.keys(groups), (i) => {
    category = Object.keys(groups)[i];
    updateBox();
    pop($('tbody'));
  });
  const select = (selector, items, fn) => {
    const el = $(selector);
    if (items)
      el.replaceChildren(...Object.entries(items).map(([key, label]) => new Option(label, key)));
    el.onchange = fn;
  };
  const updateBars = () => breakdown($('.pj-bars'), model, period, $('.pj-metric').value);
  const updateCourt = () => court($('.pj-court'), model, current(), period, $('.pj-mode').value);
  const updateTrend = () =>
    trend(
      $('.pj-line'),
      model,
      period,
      $('.pj-stat').value,
      +$('.pj-limit').value,
      current(),
      ref()
    );
  select('.pj-metric', chartStats, updateBars);
  select('.pj-mode', null, updateCourt);
  select('.pj-stat', trendStats, updateTrend);
  select(
    '.pj-limit',
    {
      5: 'Last 5 games',
      10: 'Last 10 games',
      15: 'Last 15 games',
      20: 'Last 20 games',
      Infinity: 'Full season',
    },
    updateTrend
  );
  $('.pj-bars').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) chooseQuarter(+b.dataset.q);
  };
  function updateBox() {
    $('.pj-cats')
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', b.textContent === category));
    $('thead th:nth-child(2)').textContent = !period
      ? 'Season avg'
      : history.log.length
        ? 'Sample avg'
        : 'Est. avg';
    box($('table'), category, current(), ref());
  }
  const opponent = () => league.opponents.find((t) => t.id === opponentId);
  const valid = (t) => t && !data.pool.get(playerId).records.has(t.id);
  function change(id, draft = custom) {
    if (!valid(league.opponents.find((t) => t.id === id))) return;
    opponentId = id;
    custom = draft;
    render();
  }
  f.opp.onchange = () => change(f.opp.value);
  $('.pj-settings').onclick = () =>
    settingsPanel(dialog, model, custom, league.opponents.filter(valid), simulate, change);
  function impact(team) {
    const hint = $('.pj-hints b');
    const show = (t) => (hint.textContent = t.alias + ' · ' + fmt(t.allowed));
    show(team);
    const rail = $('.pj-rail');
    const nodes = new Map([...rail.children].map((b) => [b.value, b]));
    league.ranked.forEach((t, i) => {
      const b = nodes.get(t.id) ?? document.createElement('button');
      b.value = t.id;
      b.disabled = !valid(t);
      b.setAttribute('aria-label', t.name + ' · ' + fmt(t.allowed) + ' points allowed');
      b.setAttribute('aria-pressed', t === team);
      b.onclick = () => change(t.id);
      b.onmouseenter = b.onfocus = () => show(t);
      b.onmouseleave = b.onblur = () => show(team);
      b.style.setProperty('--height', (100 * (t.allowed - league.baseline)) / league.range + '%');
      if (rail.children[i] !== b) rail.insertBefore(b, rail.children[i] ?? null);
      nodes.delete(t.id);
    });
    for (const b of nodes.values()) b.remove();
    rail.hidden = !league.ranked.length;
    const { avg, factors } = model.match;
    $('.pj-factor').textContent = team.alias;
    const legacy = project(seasonAverages(source.player), team.allowed, avg.allowed);
    $('.pj-legacy').textContent =
      legacy.factor === null
        ? ''
        : 'The original full-game baseline multiplies season points by opponent points allowed / league average (capped at 0.85–1.15). Here it gives ' +
          fmt(legacy.scoring[0].season) +
          ' × ' +
          fmt(legacy.factor, 3) +
          ' = ' +
          fmt(legacy.scoring[0].projected) +
          ' points.';
    $('.pj-why').textContent =
      num(team.allowed) && num(avg.allowed)
        ? team.alias +
          ' allow ' +
          fmt(team.allowed) +
          ' points per game (' +
          delta(team.allowed, avg.allowed) +
          ' vs league). Matchup adjustments to 2PT and 3PT accuracy are ' +
          fmt(factors.two, 3) +
          '× and ' +
          fmt(factors.three, 3) +
          '×.'
        : 'Incomplete league data. Missing adjustments stay neutral.';
    const grid = $('.pj-versus');
    grid.replaceChildren();
    for (const [k, label] of Object.entries(comparison)) {
      const a = team[k],
        b = avg[k];
      if (!num(a) || !num(b) || b <= 0) continue;
      const row = document.createElement('div');
      const d = k === 'ppp' ? 2 : 1;
      row.className = k === 'pace' ? '' : tone(a, b, k === 'to', d);
      row.innerHTML =
        '<span>' +
        label +
        '</span><i style="--v:' +
        Math.min(100, (50 * a) / b) +
        '%"></i><b>' +
        fmt(a, d, k === 'threePct' ? '%' : '') +
        ' / ' +
        fmt(b, d, k === 'threePct' ? '%' : '') +
        '</b>';
      row.dataset.help =
        label +
        ' · Opponent / league average' +
        (k === 'pace'
          ? ''
          : row.className === 'positive'
            ? ' · Favorable'
            : row.className === 'negative'
              ? ' · Unfavorable'
              : '');
      row.tabIndex = 0;
      grid.append(row);
    }
    const vs = model.vs;
    $('.pj-vs').textContent =
      'Opponent / league average · ' +
      (vs.length
        ? fmt(vs.reduce((a, g) => a + (period ? g.quarters[period - 1] : g).pts, 0) / vs.length) +
          ' PTS vs ' +
          team.alias +
          ' in ' +
          vs.length +
          (vs.length === 1 ? ' logged game.' : ' logged games.')
        : 'No recorded meetings in this sample.');
  }

  function render() {
    hideTip();
    model = simulate(opponentId, custom);
    const row = current(),
      base = ref(),
      team = opponent();
    f.opp.value = opponentId;
    f.vs.textContent = team?.alias ?? '—';
    if (f.logo.dataset.team !== opponentId) {
      f.logo.replaceChildren(
        team
          ? NBAIdentity.avatar(
              data.teams.find((t) => t.id === opponentId),
              'team'
            )
          : ''
      );
      f.logo.dataset.team = opponentId;
    }
    f.headline.textContent = 'Projected ' + (period ? 'Q' + period + ' ' : '') + 'points';
    count(f.score, row.pts);
    f.delta.className = tone(row.pts, base.pts);
    f.delta.textContent = delta(row.pts, base.pts) + ' PTS';
    f.season.textContent =
      (!period ? 'Season avg ' : history.log.length ? 'Sample avg ' : 'Est. avg ') + fmt(base.pts);
    $('.pj-range').textContent =
      (!period && model.interval
        ? 'Illustrative ' + model.interval.map((v) => fmt(v, 0)).join('–') + ' · '
        : '') +
      model.reliability +
      ' reliability';
    $('.pj-period')
      .querySelectorAll('button')
      .forEach((b, i) => b.setAttribute('aria-pressed', period === i));
    root.querySelectorAll('.pj-when').forEach((el) => (el.textContent = periods[period]));
    const changed = Object.keys(custom).length > 0;
    $('.pj-settings').classList.toggle('changed', changed);
    $('.pj-settings').disabled = !team;
    $('.pj-settings span').textContent = changed ? 'Custom settings' : 'Game settings';
    $('.hero').classList.toggle('custom', changed);
    $('.pj-range').classList.toggle('has-range', !period && !!model.interval);

    $('.sample').textContent =
      (changed ? 'Custom scenario' : 'Model projection') +
      ' · ' +
      (data.archive ? 'Season archive' : 'Regulation');
    keyStats($('.pj-key'), row, period);
    $('.pj-legend .past').textContent = history.log.length
      ? 'Recorded avg · ' + history.log.length + (history.log.length === 1 ? ' game' : ' games')
      : 'Season avg · estimated split';
    updateBars();
    gauge($('.pj-gauge'), model, row);
    $('.pj-quality').textContent =
      'Estimated workload' +
      ([
        model.work.week,
        model.work.recent,
        model.settings.pace,
        model.settings.rest,
        model.settings.usage,
      ].every(num)
        ? ' · Game statistics only.'
        : ' · Limited data');
    updateBox();
    updateCourt();
    odds($('.pj-odds'), row, period);
    updateTrend();
    $('.pj-factor').closest('article').hidden = !team;
    if (team) impact(team);
    $('.pj-reference').textContent = !model.available
      ? 'Playing time is unavailable for this player.'
      : period
        ? history.log.length
          ? 'Quarter averages use logged regulation games only.'
          : 'Quarter averages use the estimated rotation. No logged splits.'
        : 'Season averages include recorded overtime. Projections exclude overtime.';
    const { test } = model;
    $('.pj-weight').textContent =
      'Season rates anchor per-minute output. Recent games receive up to ' +
      fmt(test.weight * 100, 0, '%') +
      ' weight (60% last ten, 40% last five), reduced below ten games.';
    $('.pj-test').textContent = test.n
      ? 'On ' +
        test.n +
        ' prior forecasts, points MAE / RMSE were ' +
        fmt(test.model.mae, 2) +
        ' / ' +
        fmt(test.model.rmse, 2) +
        ' vs ' +
        fmt(test.baseline.mae, 2) +
        ' / ' +
        fmt(test.baseline.rmse, 2) +
        ' for the running average.'
      : 'At least six recorded games are needed for a historical test.';
    const btn = $('.pj-source button');
    $('.pj-source p').textContent = history.busy
      ? 'Loading game history…'
      : history.error
        ? 'History unavailable. Showing available data.'
        : history.log.length +
          (history.log.length === 1 ? ' player game loaded' : ' player games loaded') +
          (history.missing ? ' · ' + history.missing + ' incomplete games excluded' : '') +
          (history.remaining ? ' · ' + history.remaining + ' team games not loaded' : '');
    btn.hidden = history.busy || (!history.error && !history.remaining);
    btn.textContent = history.error ? 'Retry' : 'Load ' + Math.min(5, history.remaining) + ' more';
    btn.onclick = () => (history.more ? history.more() : loadHistory());
  }
  function loadHistory() {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    const player = data.pool.get(playerId);
    function update(next) {
      if (signal.aborted) return;
      history = next;
      source = prepare(player, history);
      render();
    }
    historyFor(player, data, signal, update).catch(() =>
      update({ log: [], rest: null, error: true })
    );
  }
  const name = f.name,
    lines = name.querySelector('.lines');
  function fitName() {
    if (!name.clientWidth) return;
    lines.style.removeProperty('font-size');
    const size = parseFloat(getComputedStyle(name).fontSize);
    const widest = Math.max(...Array.from(lines.children, (n) => n.getBoundingClientRect().width));
    if (widest > name.clientWidth)
      lines.style.fontSize = Math.floor((size * name.clientWidth) / widest) + 'px';
  }
  new ResizeObserver(fitName).observe(root);
  document.fonts.ready.then(fitName);
  document.fonts.addEventListener('loadingdone', fitName);

  function selectPlayer(id) {
    const player = data.pool.get(id);
    if (!player) return;
    const switched = playerId !== id || previousPlayer !== player;
    if (switched) {
      custom = {};
      history = { log: [], rest: null, busy: true };
      controller?.abort();
      controller = null;
      dialog.close();
    }
    playerId = id;
    const option = options.find((o) => o.id === id);
    if (!valid(opponent())) {
      const teams = league.opponents.filter(valid);
      opponentId = (
        teams.find((t) => t.alias === 'DAL') ??
        teams.find((t) => t.alias === 'LAL') ??
        teams[0]
      )?.id;
    }
    for (const item of f.opp.options) item.disabled = player.records.has(item.value);
    search.render(
      h(PlayerSearch, {
        side: option,
        options,
        index: 'predict',
        triggerLabel: 'Change player',
        onSelect: (_, value) => selectPlayer(value),
      })
    );
    f.abbr.textContent = option.detail;
    if (switched) {
      const jersey = player.jersey_number,
        games = player.total?.games_played;
      f.jersey.textContent = jersey ?? '';
      f.info.textContent = [
        player.primary_position || player.position,
        jersey != null && jersey !== '' ? '#' + jersey : '',
        num(games) ? games + (games === 1 ? ' game' : ' games') : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const [first, ...rest] = option.name.trim().split(/\s+/),
        given = document.createElement('span'),
        family = document.createElement('span');
      given.textContent = first;
      family.textContent = rest.join(' ');
      lines.replaceChildren(given, document.createElement('br'), family);
      name.setAttribute('aria-label', option.name);
      fitName();
      pop(name);
      stopPortrait?.();
      stopPortrait = portrait(
        f.portrait,
        player,
        option.name,
        data.teams.find((t) => player.records.has(t.id))
      );
      previousPlayer = player;
    }
    source = prepare(player, history);
    render();
    if (!data.pending && !controller) loadHistory();
  }
  new MutationObserver(() => {
    if (!root.classList.contains('active')) {
      controller?.abort();
      controller = null;
      stopPortrait?.();
      dialog.close();
      hideTip();
    }
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  return (next) => {
    data = next;
    if (season !== data.label) {
      const selects = seasonControls().querySelectorAll('select');
      root.querySelectorAll('.eyebrow label').forEach((item, i) => {
        const select = selects[i];
        item.replaceChildren(select.selectedOptions[0].textContent, select);
      });
      season = data.label;
    }
    content.hidden = !data.pool.size;
    status.replaceChildren();
    if (!data.pool.size) {
      controller?.abort();
      controller = null;
      previousPlayer = null;
      stopPortrait?.();
      dialog.close();
      if (data.pending) status.append(loader('Loading predictions…'));
      else status.textContent = 'Player data unavailable. Try another season or check back later.';
      return;
    }
    if (data.failed && !data.pending)
      status.textContent = 'Some team feeds are unavailable. The player list may be incomplete.';
    league = leagueProfile(data);
    options = data.items.map(([id, name]) => ({
      id,
      name,
      detail: data.badges(data.pool.get(id)),
      avatar: () => {
        const avatar = NBAIdentity.avatar(data.pool.get(id)),
          local = portraits.get(id),
          image = avatar.querySelector('img');
        if (local && image) image.src = local.heroImage;
        return avatar;
      },
    }));
    if (
      f.opp.options.length !== league.opponents.length ||
      league.opponents.some((t, i) => f.opp.options[i].value !== t.id)
    )
      f.opp.replaceChildren(...league.opponents.map((t) => new Option(t.name, t.id)));
    const initial = data.pool.has(featuredPlayers.LAL.id) ? featuredPlayers.LAL.id : options[0].id;
    selectPlayer(data.pool.has(playerId) ? playerId : initial);
  };
}
