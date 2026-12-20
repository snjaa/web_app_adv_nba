import { createRoot, h } from '../../js/core/runtime.js';
import { PlayerSearch } from '../../js/components/PlayerSearch.js';
import { featuredPlayers } from '../../js/core/featuredPlayers.js';
import { NBAIdentity } from '../../shell/nba-identity.js';
import { loader, watchPortrait } from '../../js/components/LoadingIndicator.js';
import { matchupData, project, seasonAverages } from './projection-model.js';

const portraits = new Map(Object.values(featuredPlayers).map((p) => [p.id, p]));
const format = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '—');
function signed(x, d = 1) {
  if (!Number.isFinite(x)) return '—';
  return (x > 0 ? '+' : x < 0 ? '−' : '') + format(Math.abs(x), d);
}
function pop(node) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    node.animate(
      [
        { opacity: 0.32, translate: '0 6px' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 260, easing: 'ease-out' }
    );
}
function portrait(host, player, name) {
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
    if (image.isConnected) pop(image);
  };
  image.onerror = () => {
    if (!image.isConnected) return;
    if (urls.length) image.src = urls.shift();
    else image.remove();
  };
  host.replaceChildren();
  if (urls.length) {
    image.src = urls.shift();
    host.append(image);
    return watchPortrait(host, image);
  }
}
function explain(node, team, mean, factor, pending) {
  if (factor === null) {
    node.textContent = pending
      ? 'Loading opponent and league averages…'
      : 'A full league average is unavailable for this season. Try a different season or stage.';
    return;
  }
  const club = document.createElement('strong'),
    impact = document.createElement('strong');
  club.textContent = team.name;
  const diff = team.allowed - mean;
  const gap =
    Math.abs(diff) < 0.05
      ? 'level with'
      : format(Math.abs(diff)) + (diff > 0 ? ' above' : ' below');
  const effect = 100 * Math.abs(factor - 1);
  impact.textContent = format(effect) + '%.';
  node.replaceChildren(
    club,
    ' allow ' + format(team.allowed) + ' points per game, ' + gap + ' the league average. ',
    effect < 0.05
      ? 'The scoring estimate stays at the season average.'
      : 'That ' + (factor > 1 ? 'raises' : 'lowers') + ' the scoring estimate by '
  );
  if (effect >= 0.05) node.append(impact);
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
              >vs <strong data-field="vs"></strong><span class="down"></span
              ><select data-field="opp" aria-label="Opponent"></select
            ></label>
          </div>
        </div>
        <div class="art">
          <b data-field="jersey" aria-hidden="true"></b><span data-field="portrait"></span>
        </div>
        <div class="out" aria-live="polite">
          <div class="label">Projected points</div>
          <div class="big" data-field="score"></div>
          <div class="trend"><b data-field="delta"></b><span data-field="season"></span></div>
        </div>
      </section>
      <div class="layout">
        <article>
          <div class="line">
            <h2>Box score</h2>
            <div class="tabs">
              <button aria-pressed="true" data-field="scoring">Scoring</button
              ><button aria-pressed="false" data-field="other">Other stats</button>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Stat</th>
                <th>Season</th>
                <th>Projected</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody data-field="rows"></tbody>
          </table>
          <p class="foot" data-field="foot"></p>
        </article>
        <article class="impact">
          <div class="line">
            <h2>Matchup impact</h2>
            <b class="factor" data-field="factor"></b>
          </div>
          <p data-field="why"></p>
          <div
            class="rail"
            data-field="bars"
            role="group"
            aria-label="Points allowed by team. Choose a bar to change opponent."
          ></div>
          <div class="barLabels">
            <span>Fewest allowed</span><strong class="hint" data-field="hint"></strong
            ><span>Most allowed</span>
          </div>
          <div class="math">
            <div><small>Season PTS</small><b data-field="avg"></b></div>
            <span>×</span>
            <div><small data-field="oppLabel"></small><b data-field="allowed"></b></div>
            <span>÷</span>
            <div><small>League avg</small><b data-field="league"></b></div>
            <span>=</span>
            <div><small>Projected</small><b data-field="total"></b></div>
          </div>
        </article>
      </div>
      <details>
        <summary>How is this calculated?</summary>
        <p data-field="method"></p>
      </details>
    </div>`;
  const fields = Object.fromEntries(
    [...root.querySelectorAll('[data-field]')].map((n) => [n.dataset.field, n])
  );
  const content = root.querySelector('.projection-content'),
    status = root.querySelector('.projection-status');
  const search = createRoot(root.querySelector('.player-search'));
  const { name, score, opp, bars, rows } = fields;
  const text = (key, value) => {
    fields[key].textContent = value;
  };
  let playerId,
    opponentId,
    season,
    stageLabel,
    other = false,
    previousPlayer,
    stopPortrait,
    league,
    options,
    pool,
    pending,
    matchup;
  const lines = name.querySelector('.lines');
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

  function heading(label, archive) {
    const selects = seasonControls().querySelectorAll('select');
    root.querySelectorAll('.eyebrow label').forEach((item, i) => {
      const select = selects[i];
      item.replaceChildren(select.selectedOptions[0].textContent, select);
    });
    season = label;
    stageLabel = Array.from(selects, (s) => s.selectedOptions[0].textContent).join(' ');
    root.querySelector('.sample').textContent =
      (archive ? 'Season archive' : 'Season stats') + '  ·  Per game';
  }
  function table() {
    rows.replaceChildren();
    for (const { label, season, projected, change, decimals } of other
      ? matchup.other
      : matchup.scoring) {
      const row = rows.insertRow();
      for (const cell of [
        label,
        format(season, decimals),
        format(projected, decimals),
        signed(change, decimals),
      ])
        row.insertCell().textContent = cell;
    }
    fields.scoring.setAttribute('aria-pressed', !other);
    fields.other.setAttribute('aria-pressed', other);
    text(
      'foot',
      other
        ? 'These six stats use the player’s season averages.'
        : 'Points and made shots are adjusted for the opponent.'
    );
  }
  function hint(team) {
    text('hint', team ? team.alias + ' · ' + format(team.allowed) : '—');
  }
  const opponent = () => league.opponents.find((t) => t.id === opponentId);
  function update() {
    const team = opponent();
    const { mean } = league;
    const player = pool.get(playerId);
    matchup = project(seasonAverages(player), team?.allowed, mean);
    const { season: base, projected, change } = matchup.scoring[0];
    const { factor } = matchup;
    const next = format(projected);
    const changed = score.textContent !== next;
    opp.value = opponentId;
    text('vs', team?.alias ?? '—');
    text('avg', format(base));
    text('score', next);
    text('total', next);
    text('season', 'Season avg. ' + format(base));
    text('delta', signed(change) + ' PTS');
    text('allowed', format(team?.allowed, 2));
    text('league', format(mean, 2));
    text('oppLabel', (team?.alias ?? 'Opponent') + ' allowed');
    text('factor', factor === null ? '—' : format(factor, 3) + '×');
    explain(fields.why, team, mean, factor, pending);
    if (base === null)
      fields.why.textContent =
        'No scoring average is available for this player in the selected season.';
    hint(team);
    for (const b of bars.children) {
      b.disabled = player.records.has(b.value);
      b.setAttribute('aria-pressed', b.value === opponentId);
    }
    table();
    if (changed) pop(score);
  }
  function chooseOpponent(id) {
    if (pool.get(playerId).records.has(id)) return;
    opponentId = id;
    update();
  }
  function chart() {
    const { ranked, baseline, range } = league;
    // Reuse buttons on refresh so keyboard navigation survives feed updates.
    const existing = new Map([...bars.children].map((b) => [b.value, b]));
    ranked.forEach((team, index) => {
      const b = existing.get(team.id) ?? document.createElement('button');
      b.type = 'button';
      b.value = team.id;
      b.dataset.tip = team.alias + ' · ' + format(team.allowed);
      b.setAttribute('aria-label', team.name + ', ' + format(team.allowed) + ' points allowed');
      b.onclick = () => chooseOpponent(team.id);
      b.onmouseenter = b.onfocus = () => hint(team);
      b.onmouseleave = b.onblur = () => hint(opponent());
      if (!b.firstChild) b.append(document.createElement('i'));
      b.firstChild.style.height = (100 * (team.allowed - baseline)) / range + '%';
      if (bars.children[index] !== b) bars.insertBefore(b, bars.children[index] ?? null);
      existing.delete(team.id);
    });
    for (const b of existing.values()) b.remove();
  }
  function selectPlayer(id) {
    playerId = id;
    const player = pool.get(id);
    const option = options.find((o) => o.id === id);
    const own = player.records;
    const valid = (t) => t && !own.has(t.id);
    const teams = league.opponents;
    if (!valid(opponent())) {
      const preferred =
        teams.find((t) => t.alias === 'DAL' && valid(t)) ??
        teams.find((t) => t.alias === 'LAL' && valid(t));
      opponentId = (preferred ?? teams.find(valid))?.id ?? '';
    }
    for (const item of opp.options) item.disabled = own.has(item.value);
    search.render(
      h(PlayerSearch, {
        side: option,
        options,
        index: 'predict',
        triggerLabel: 'Change player',
        onSelect: (_, value) => selectPlayer(value),
      })
    );
    const jersey = player.jersey_number;
    const games = player.total?.games_played;
    text('abbr', option.detail);
    text('jersey', jersey ?? '');
    text(
      'info',
      [
        player.primary_position || player.position,
        jersey != null && jersey !== '' ? '#' + jersey : '',
        Number.isFinite(games) ? games + (games === 1 ? ' game' : ' games') : '',
      ]
        .filter(Boolean)
        .join(' · ')
    );
    if (previousPlayer !== player) {
      const [first, ...rest] = option.name.trim().split(/\s+/);
      const given = document.createElement('span'),
        family = document.createElement('span');
      given.textContent = first;
      family.textContent = rest.join(' ');
      lines.replaceChildren(given, document.createElement('br'), family);
      name.setAttribute('aria-label', option.name);
      fitName();
      pop(name);
      stopPortrait?.();
      stopPortrait = portrait(fields.portrait, player, option.name);
      previousPlayer = player;
    }
    update();
  }
  opp.onchange = () => chooseOpponent(opp.value);
  for (const key of ['scoring', 'other'])
    fields[key].onclick = () => {
      other = key === 'other';
      table();
      pop(rows);
    };
  return (data) => {
    if (season !== data.label) heading(data.label, data.archive);
    pending = data.pending;
    pool = data.pool;
    content.hidden = !pool.size;
    status.replaceChildren();
    if (!pool.size) {
      stopPortrait?.();
      previousPlayer = null;
      if (pending) status.append(loader('Loading predictions…'));
      else status.textContent = 'Player data unavailable. Try another season or check back later.';
      return;
    }
    if (data.failed && !pending)
      status.textContent = 'Some team feeds are unavailable. The player list may be incomplete.';
    league = matchupData(data.teams, data.feeds, data.standings);
    options = data.items.map(([id, name]) => ({
      id,
      name,
      detail: data.badges(pool.get(id)),
      avatar: () => {
        const avatar = NBAIdentity.avatar(pool.get(id));
        const local = portraits.get(id);
        const image = avatar.querySelector('img');
        if (local && image) image.src = local.heroImage;
        return avatar;
      },
    }));
    if (
      opp.options.length !== league.opponents.length ||
      league.opponents.some((t, i) => opp.options[i].value !== t.id)
    )
      opp.replaceChildren(...league.opponents.map((t) => new Option(t.name, t.id)));
    chart();
    text(
      'method',
      'Source: ' +
        stageLabel +
        ' · ' +
        (data.archive ? 'Project NBA archive' : 'Sportradar NBA') +
        '. We divide the opponent’s points allowed per game by the average across all teams and limit the multiplier to 0.85–1.15. We apply it to points and made shots. Other stats stay at season averages. Select a bar to change the opponent. Bars show points allowed above a ' +
        league.baseline +
        '-point baseline. Values are rounded for display. This estimate has not been validated and does not account for injuries, minutes or lineup changes.'
    );
    const initial = pool.has(featuredPlayers.LAL.id) ? featuredPlayers.LAL.id : options[0].id;
    selectPlayer(pool.has(playerId) ? playerId : initial);
  };
}
