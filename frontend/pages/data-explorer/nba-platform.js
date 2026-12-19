import {
  LoadingIndicator,
  loader,
  beginLoading,
  busyButton,
  watchPortrait,
} from '../../js/components/LoadingIndicator.js';
import { mountLineup } from './lineup.js';
import { Comparison } from '../../js/components/Comparison.js';
import { createRoot, h } from '../../js/core/runtime.js';
import { teamValues, playerValues, recentMeetings } from './comparison-model.js';
import { formatTipOff } from '../../js/core/game-time.js';
import { tiltCard } from '../../js/core/cardTilt.js';
import { renderPerformances } from './performance-cards.js';
import { careerChart } from './career-chart.js';
import { teamLogoUrl, teams as brands, matchupColors } from '../../js/core/theme.js';
import { NBAIdentity } from '../../shell/nba-identity.js';
import { CourtStudio } from '../../shell/studio.js';
import { combine, rating } from './statistics.js';
import { createNBAClient } from '../../js/services/nba.js';
import { accountStore } from '../../js/core/account.js';
(() => {
  'use strict';
  const E = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = String(text);
      return n;
    },
    N = (n) => (Number.isFinite(n) ? n.toFixed(1) : '—'),
    pct = (n) => (Number.isFinite(n) ? (n * 100).toFixed(1) + '%' : '—');
  const media = NBAIdentity;
  function playerLink(p) {
    media.register({ ...pool.get(p.id), ...p });
    const b = button('', () => showProfile(p.id), 'api-link');
    b.append(media.label(p, 'player', playerName(p)));
    return b;
  }
  function teamLabel(p, text) {
    media.register({ ...team(p?.id), ...p }, 'team');
    return media.label(p, 'team', text || name(p));
  }

  let year = String(new Date().getUTCFullYear() - (new Date().getUTCMonth() < 8 ? 1 : 0)),
    stage = 'REG',
    version = 0,
    teamList = [],
    standings = null,
    leaders = null,
    injuries = null,
    pool = new Map(),
    teamData = new Map(),
    completed = 0,
    failed = 0,
    profileToken = 0;
  const api = createNBAClient(() => ({ season: year, stage }));
  let usesArchive = false;
  const sections = {};
  for (const id of ['dashboard', 'players', 'teams', 'compare', 'duel', 'predict', 'standings']) {
    const old = document.getElementById(id);
    old.id = 'demo-' + id;
    old.hidden = true;
    old.classList.remove('active');
    const root = E('section', 'view nba-data-view');
    root.id = id;
    old.after(root);
    sections[id] = root;
  }
  // Stop the retired simulation; its hidden DOM remains only for legacy initialization compatibility.
  if (typeof playing !== 'undefined') playing = false;
  const strip = document.querySelector('.topstrip');
  [...strip.children].forEach((n) => (n.hidden = true));
  strip.append(
    E('strong', '', 'COURTSIDE IQ · NBA DATA'),
    E('span', '', 'Official game and season feeds · reconstructed court animation')
  );
  const guide = document.querySelector('.demo');
  guide.replaceChildren();
  guide.classList.add('api-seasonbar');
  guide.append(E('strong', '', 'NBA DATA EXPLORER'));
  const yearSelect = E('select', 'formcontrol'),
    stageSelect = E('select', 'formcontrol');
  yearSelect.setAttribute('aria-label', 'Statistics season');
  stageSelect.setAttribute('aria-label', 'Season type');
  for (let y = new Date().getUTCFullYear(); y >= 2018; y--) {
    const o = E('option', '', `${y}–${String(y + 1).slice(-2)}`);
    o.value = y;
    yearSelect.append(o);
  }
  yearSelect.value = year;
  for (const [v, t] of [
    ['REG', 'Regular season'],
    ['PRE', 'Preseason'],
    ['PST', 'Playoffs'],
  ]) {
    const o = E('option', '', t);
    o.value = v;
    stageSelect.append(o);
  }
  const loading = E('span', 'api-loading');
  guide.append(yearSelect, stageSelect, loading);
  const refresh = E('button', 'pillbtn', 'Reload data');
  refresh.onclick = async () => {
    if (refresh.disabled) return;
    const finish = busyButton(refresh, 'Refreshing data…');
    try {
      api.clearCache();
      const view = activeView();
      await boot(true);
      if (view === 'dashboard')
        await Promise.all([jobs.get('recent-performances'), jobs.get('upcoming')]);
    } finally {
      finish();
      syncProgress();
    }
  };
  guide.append(refresh);
  yearSelect.onchange = stageSelect.onchange = () => {
    year = yearSelect.value;
    stage = stageSelect.value;
    boot();
  };
  const footer = document.querySelector('.footer');
  footer.replaceChildren(
    E('span', '', '© COURTSIDE IQ · Not affiliated with the NBA'),
    E('span', '', 'Source: Sportradar NBA · Predictions and movement are estimates')
  );
  const oldSearch = document.getElementById('globalSearch'),
    search = oldSearch.cloneNode(true);
  oldSearch.replaceWith(search);
  search.placeholder = 'Search NBA players…';
  search.addEventListener('input', () => {
    state.query = search.value;
    navigate('players');
    renderPlayers();
  });
  const notification = document.getElementById('notif');
  notification.title = 'Data refresh information';
  notification.onclick = () =>
    alert(
      'Team season statistics are cached for up to 48 hours. Live games refresh every 30 seconds while open. Use the selector above to change seasons.'
    );
  const state = {
    query: '',
    team: 'all',
    position: 'all',
    leader: 'points',
    teamA: '',
    teamB: '',
    lineups: null,
    lineupTab: 'Overview',
    duel: ['', ''],
    predictPlayer: '',
    opponent: '',
  };
  function name(t) {
    return [t?.market, t?.name].filter(Boolean).join(' ') || 'Unknown team';
  }
  function label() {
    return `${year}–${String(+year + 1).slice(-2)} · ${stage}`;
  }
  function team(id) {
    return teamList.find((t) => t.id === id);
  }
  function title(id, h, sub) {
    const root = sections[id];
    root.replaceChildren();
    const top = E('div', 'sectionhead');
    const text = E('div');
    text.append(
      E('span', 'rp-kicker', 'SPORTRADAR NBA · ' + label()),
      E('h2', 'pagetitle', h),
      E('p', 'pagelead', sub)
    );
    top.append(text);
    root.append(top);
    return root;
  }
  function card(title) {
    return CourtUI.element(CourtUI.Card, { title });
  }
  function note(root, text) {
    root.append(E('p', 'secinfo', text));
  }
  function button(text, fn, cls = 'pillbtn') {
    const b = E('button', cls, text);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function message(root, text) {
    root.append(E('p', 'api-message', text));
  }
  function table(headers, rows) {
    return CourtUI.element(CourtUI.DataTable, { headers, rows });
  }
  function select(labelText, items, value, change) {
    const label = E('label', 'api-field', labelText),
      s = E('select', 'formcontrol');
    items.forEach(([id, text]) => {
      const o = E('option', '', text);
      o.value = id;
      s.append(o);
    });
    s.value = value;
    const preview = E('span', 'api-selection-preview');
    function update() {
      preview.replaceChildren();
      const p = media.resolve(s.value);
      if (p) preview.append(media.label(p, p.kind, p.full_name || name(p)));
    }
    s.onchange = () => {
      update();
      change(s.value);
    };
    label.append(s, preview);
    update();
    return label;
  }
  function mergeStats(data) {
    teamData.set(data.id, data);
    media.register(data, 'team');
    for (const p of data.players || []) {
      let old = pool.get(p.id);
      if (!old) old = { ...p, records: new Map() };
      old.records.set(data.id, { total: p.total, average: p.average });
      Object.assign(old, combine([...old.records.values()]));
      pool.set(p.id, old);
      media.register(old);
    }
  }
  const metrics = [
    ['points', 'PTS'],
    ['rebounds', 'REB'],
    ['assists', 'AST'],
    ['steals', 'STL'],
    ['blocks', 'BLK'],
    ['turnovers', 'TO'],
    ['personal_fouls', 'PF'],
    ['three_points_made', '3PM'],
    ['two_points_made', '2PM'],
    ['free_throws_made', 'FTM'],
  ];
  function statsGrid(p) {
    return CourtUI.element(CourtUI.StatGrid, {
      items: metrics.map(([key, l]) => ({
        key,
        label: CourtStudio.statLabel(key) + ' · ' + l,
        value: N(p?.average?.[key]),
      })),
    });
  }
  function playerName(p) {
    return p?.full_name || [p?.first_name, p?.last_name].filter(Boolean).join(' ') || 'Player';
  }
  function poolItems() {
    return [...pool.values()]
      .sort((a, b) => playerName(a).localeCompare(playerName(b)))
      .map((p) => [p.id, playerName(p)]);
  }
  function teamItems() {
    return teamList.map((t) => [t.id, name(t)]);
  }
  function badges(p) {
    return [...(p.records?.keys() || [])].map((id) => team(id)?.alias || 'NBA').join(' / ');
  }
  function face(p, size = '260x190') {
    const wrap = E(
      'div',
      'api-face',
      playerName(p)
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
    );
    if (/^\d+$/.test(String(p.reference || ''))) {
      const img = E('img');
      img.src = `https://cdn.nba.com/headshots/nba/latest/${size}/${p.reference}.png`;
      img.alt = playerName(p);
      img.loading = 'lazy';
      img.onerror = () => img.remove();
      if (size === '1040x760') {
        img.loading = 'eager';
        stopPortrait = watchPortrait(wrap, img);
      }
      wrap.append(img);
    }
    return wrap;
  }
  function playerCard(p) {
    const clubs = [...(p.records?.keys() || [])]
      .map((id) => team(id))
      .filter(Boolean)
      .map((t) => teamLabel(t, t.alias));
    return CourtUI.element(CourtUI.PlayerCard, {
      player: p,
      name: playerName(p),
      face: face(p),
      clubs,
      teamNames: badges(p),
      format: N,
      onOpen: showProfile,
    });
  }
  const detailDialog = E('dialog', 'api-detail-dialog');
  detailDialog.setAttribute('aria-labelledby', 'api-detail-title');
  document.body.append(detailDialog);
  let detailOrigin = null,
    closeTimer,
    finishDetail,
    stopPortrait;
  function closeDetail() {
    if (!detailDialog.open) return;
    stopPortrait?.();
    finishDetail?.();
    profileToken++;
    detailDialog.classList.add('is-closing');
    clearTimeout(closeTimer);
    closeTimer = setTimeout(
      () => {
        detailDialog.close();
        detailDialog.classList.remove('is-closing');
        document.body.classList.remove('api-detail-open');
        if (detailOrigin?.isConnected) detailOrigin.focus({ preventScroll: true });
      },
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180
    );
  }
  detailDialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeDetail();
  });
  detailDialog.addEventListener('click', (e) => {
    if (e.target === detailDialog) {
      const r = detailDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        closeDetail();
    }
  });
  function openDetail(title, id) {
    stopPortrait?.();
    finishDetail?.();
    clearTimeout(closeTimer);
    detailDialog.classList.remove('is-closing');
    if (!detailDialog.open) detailOrigin = document.activeElement;
    const head = E('header', 'api-detail-header'),
      heading = E('h2', '', title);
    heading.id = 'api-detail-title';
    const close = button('✕', closeDetail, 'api-detail-close');
    close.setAttribute('aria-label', 'Close details');
    close.autofocus = true;
    head.append(heading, close);
    const area = E('div', 'api-detail-body');
    area.id = id;
    area.setAttribute('aria-live', 'polite');
    detailDialog.replaceChildren(head, area);
    if (!detailDialog.open) detailDialog.showModal();
    document.body.classList.add('api-detail-open');
    detailDialog.scrollTop = 0;
    close.focus({ preventScroll: true });
    return area;
  }
  function renderPlayers() {
    const root = title(
      'players',
      'Player Explorer',
      'Season statistics for players who appeared in the selected season. Profiles include current biographical data.'
    );
    const tools = E('div', 'api-toolbar'),
      q = E('input', 'formcontrol');
    q.placeholder = 'Search player name';
    q.value = state.query;
    q.setAttribute('aria-label', 'Search player name');
    q.oninput = () => {
      state.query = q.value;
      draw();
    };
    tools.append(
      q,
      select('Season team', [['all', 'All teams'], ...teamItems()], state.team, (v) => {
        state.team = v;
        draw();
      }),
      select(
        'Position',
        [
          ['all', 'All positions'],
          ['G', 'Guard'],
          ['F', 'Forward'],
          ['C', 'Center'],
        ],
        state.position,
        (v) => {
          state.position = v;
          draw();
        }
      )
    );
    root.append(tools);
    const count = E('p', 'secinfo'),
      grid = E('div', 'api-player-grid');
    root.append(count, grid);
    function draw() {
      grid.replaceChildren();
      const ps = [...pool.values()]
        .filter(
          (p) =>
            playerName(p).toLowerCase().includes(state.query.toLowerCase()) &&
            (state.team === 'all' || p.records.has(state.team)) &&
            (state.position === 'all' || p.position?.includes(state.position))
        )
        .sort((a, b) => (b.average?.points || 0) - (a.average?.points || 0));
      count.textContent = `${ps.length} matching players · ${completed}/${teamList.length} team feeds loaded${failed ? ' · ' + failed + ' unavailable' : ''}`;
      ps.forEach((p) => grid.append(tiltCard(playerCard(p))));
      if (!ps.length) {
        if (directoryPending() && !pool.size)
          grid.append(loader(state.query ? 'Searching players…' : 'Loading players…'));
        else if (directoryPending()) return;
        else
          message(
            grid,
            hierarchyFailed
              ? 'Player directory unavailable. Use Reload data to retry.'
              : 'No matching player data.'
          );
      }
    }
    draw();
  }
  async function showProfile(id) {
    if (!accountStore.get().user) {
      navigate('login');
      return;
    }
    const known =
      pool.get(id) || favoritePlayers.get(id) || leaderStats.get(id)?.player || media.resolve(id);
    const title = playerName(known);
    const area = openDetail(title === 'Player' ? 'Player profile' : title, 'api-profile'),
      token = ++profileToken;
    const finish = (finishDetail = beginLoading(area, 'Loading player profile…', {
      size: 'large',
    }));
    try {
      const [r] = await Promise.all([api('profile', { player: id }), injuriesFeed()]);
      if (token !== profileToken || !area.isConnected) return;
      const p = r.data;
      media.register(p);
      document.getElementById('api-detail-title').textContent = playerName(p);
      area.replaceChildren();
      const hero = card(playerName(p));
      hero.classList.add('api-profile-hero');
      const portrait = face(p, '1040x760');
      hero.prepend(portrait);
      const teamRow = E('div', 'profile-team-row');
      if (p.team) {
        const currentTeam = { ...team(p.team.id), ...p.team };
        teamRow.append(E('span', '', name(currentTeam)));
        const logo = media.avatar(currentTeam, 'team').querySelector('img');
        if (logo) {
          logo.className = 'profile-watermark';
          hero.prepend(logo);
        }
      }
      if (window.CourtPersonal) teamRow.append(CourtPersonal.followButton(p, 'players'));
      hero.append(teamRow);
      const age = p.birthdate
        ? Math.floor((Date.now() - Date.parse(p.birthdate)) / 31557600000)
        : null;
      note(
        hero,
        `${name(p.team)} · ${p.primary_position || p.position || '—'} · Age ${age ?? '—'} · ${p.height ? Math.round(p.height * 2.54) + ' cm' : 'Height unavailable'} · ${p.weight ? Math.round(p.weight * 0.453592) + ' kg' : 'Weight unavailable'}`
      );
      note(
        hero,
        `Draft: ${p.draft?.year || 'Not supplied'} · Round ${p.draft?.round || '—'}, pick ${p.draft?.pick || '—'} · Rookie year ${p.rookie_year || '—'}`
      );
      note(
        hero,
        `Current roster status: ${p.status || 'Unavailable'} · Profile updated ${p.updated ? new Date(p.updated).toLocaleDateString('en-US') : 'not supplied'}`
      );
      area.append(hero);
      const season = p.seasons?.find((s) => String(s.year) === year && s.type === stage),
        st = combine(season?.teams || []);
      const statcard = card('Season averages · ' + label());
      statcard.append(statsGrid(st));
      statcard.append(
        table(
          ['FG%', '2PT%', '3PT%', 'FT%', 'Games'],
          [
            [
              pct(st.total.field_goals_pct),
              pct(st.total.two_points_pct),
              pct(st.total.three_points_pct),
              pct(st.total.free_throws_pct),
              st.total.games_played ?? '—',
            ],
          ]
        )
      );
      area.append(statcard, careerChart(p.seasons || [], stage, CourtStudio.statLabel));
      const injury = card('Current injury report');
      const entry = injuries?.teams?.flatMap((t) => t.players || []).find((x) => x.id === id);
      if (entry?.injuries?.length)
        entry.injuries.forEach((i) =>
          note(
            injury,
            `${i.status || ''} · ${i.desc || ''} · ${i.comment || ''} · Updated ${i.update_date || 'not supplied'}`
          )
        );
      else
        note(
          injury,
          injuries
            ? 'No injury entry returned. This is not a guarantee of availability.'
            : 'Injury feed unavailable.'
        );
      injury.classList.add('injury-summary');
      note(
        injury,
        'Injury status: Out — will not play; Doubtful — unlikely to play; Questionable — availability uncertain; Day To Day — evaluated daily. Status may change.'
      );
      area.append(injury);
      const career = (p.seasons || [])
        .filter((s) => s.type === 'REG')
        .map((s) => ({ year: s.year, teams: s.teams, stat: combine(s.teams || []) }))
        .sort((a, b) => b.year - a.year);
      const history = card('Career by season');
      history.append(
        table(
          ['Season', 'Teams', 'GP', 'PTS', 'REB', 'AST'],
          career.map((s) => [
            s.year + '–' + String(s.year + 1).slice(-2),
            (() => {
              const n = E('span', 'nba-match-identities');
              s.teams.forEach((t) => n.append(teamLabel(t, t.alias || t.name)));
              return n;
            })(),
            s.stat.total.games_played ?? '—',
            N(s.stat.average.points),
            N(s.stat.average.rebounds),
            N(s.stat.average.assists),
          ])
        )
      );
      const qualifying = career
        .filter((s) => s.stat.total.games_played >= 20)
        .sort((a, b) => b.stat.average.points - a.stat.average.points);
      if (qualifying.length) {
        const peak = E('div', 'achievement-tile');
        peak.append(
          E('span', 'eyebrow', 'CAREER HIGHLIGHT'),
          E(
            'strong',
            '',
            qualifying[0].year + ' · ' + N(qualifying[0].stat.average.points) + ' points per game'
          ),
          E('p', '', 'Highest scoring average among seasons with at least 20 games.')
        );
        history.prepend(peak);
      }
      if (qualifying.length)
        note(
          history,
          `Highest / lowest scoring seasons (at least 20 games): ${qualifying[0].year} · ${N(qualifying[0].stat.average.points)} PPG / ${qualifying.at(-1).year} · ${N(qualifying.at(-1).stat.average.points)} PPG. This measures scoring only.`
        );
      area.append(history);
      const extra = card('Contracts, achievements & media');
      note(
        extra,
        p.salary
          ? `Salary field reported by API: $${Number(p.salary).toLocaleString('en-US')}. The feed does not specify its contract term here.`
          : 'Salary not supplied by this profile.'
      );
      note(
        extra,
        'Historical contract terms, awards, shot-zone tracking and highlight videos are not supplied by these connected feeds.'
      );
      area.append(extra);
    } catch (e) {
      if (token === profileToken && area.isConnected) {
        area.replaceChildren(E('p', 'api-message', e.message));
        const records = pool.get(id)?.records;
        if (records?.size)
          area.append(
            careerChart(
              [{ type: stage, year: Number(year), teams: [...records.values()] }],
              stage,
              CourtStudio.statLabel
            )
          );
      }
    } finally {
      finish();
    }
  }
  function standingTeams() {
    return (standings?.conferences || []).flatMap((c) =>
      (c.divisions || []).flatMap((d) => (d.teams || []).map((t) => ({ ...t, conference: c.name })))
    );
  }
  function renderStandings() {
    const root = title(
      'standings',
      'League Standings',
      'All 30 teams · selected season and phase · official conference ranks when supplied.'
    );
    if (!standings) {
      if (waiting('standings')) root.append(loader('Loading standings…'));
      else message(root, 'Standings unavailable for this season.');
      return;
    }
    const grid = E('div', 'api-two');
    for (const c of standings.conferences || []) {
      const box = card(c.name);
      const rows = (c.divisions || [])
        .flatMap((d) => d.teams || [])
        .sort(
          (a, b) =>
            (a.rank?.conference ?? 99) - (b.rank?.conference ?? 99) ||
            (b.win_pct || 0) - (a.win_pct || 0)
        );
      box.append(
        table(
          ['Rank', 'Team', 'W', 'L', 'PCT', 'Streak'],
          rows.map((t) => [
            t.rank?.conference ?? '—',
            teamLabel(t),
            t.wins ?? '—',
            t.losses ?? '—',
            pct(t.win_pct),
            t.streak ? `${t.streak.kind} ${t.streak.length}` : '—',
          ])
        )
      );
      grid.append(box);
    }
    root.append(grid);
    note(root, `${standingTeams().length} teams returned · ${label()}`);
  }
  const comparisonHost = E('div', 'team-comparison');
  const comparisonRoot = createRoot(comparisonHost);
  let seasonGames = [],
    hierarchyFailed = false;
  const missingTeams = new Set();
  function comparisonLogo(t) {
    const logo = media.avatar(t, 'team');
    const image = logo.querySelector('img') || E('img');
    const fallback = () => {
      image.onerror = () => image.remove();
      image.alt = '';
      image.src = teamLogoUrl(t.alias);
    };
    if (image.parentNode) image.onerror = fallback;
    else {
      fallback();
      logo.append(image);
    }
    return logo;
  }
  function drawTeamComparison() {
    if (teamList.length < 2) {
      comparisonRoot.render(
        hierarchyFailed
          ? h(
              'p',
              { className: 'api-message', role: 'status' },
              'Team directory unavailable. Use Reload data to retry.'
            )
          : h(LoadingIndicator, { message: 'Loading teams…' })
      );
      return;
    }
    if (!team(state.teamA)) state.teamA = teamList[0].id;
    if (!team(state.teamB) || state.teamA === state.teamB)
      state.teamB = teamList.find((t) => t.id !== state.teamA).id;
    const records = standingTeams();
    const sides = [state.teamA, state.teamB].map((id, index) => {
      const t = team(id),
        record = records.find((r) => r.id === id);
      const color =
        brands.get(t.alias)?.primary || t.team_colors?.find((c) => c.type === 'primary')?.hex_color;
      const details = [];
      if (Number.isFinite(record?.wins) && Number.isFinite(record?.losses))
        details.push(record.wins + '–' + record.losses);
      if (record?.rank?.conference) {
        const conference = /^east/i.test(record.conference)
          ? 'East'
          : /^west/i.test(record.conference)
            ? 'West'
            : 'Conference';
        details.push('#' + record.rank.conference + ' ' + conference);
      }
      return {
        id,
        name: name(t),
        shortName: t.market && !['LA', 'Los Angeles'].includes(t.market) ? t.market : t.alias,
        alias: t.alias,
        record: details.join(' · '),
        color: /^#[a-f0-9]{6}$/i.test(color) ? color : index ? 'var(--blue)' : 'var(--red)',
        logo: () => comparisonLogo(t),
        values: teamValues(teamData.get(id)),
      };
    });
    matchupColors(sides);
    const pending = sides.filter((s) => !teamData.has(s.id) && !missingTeams.has(s.id));
    const missing = sides.filter((s) => missingTeams.has(s.id));
    const status = [];

    if (missing.length)
      status.push(
        missing.map((s) => s.alias).join(' and ') +
          ' statistics unavailable. Use Reload data to retry.'
      );
    comparisonRoot.render(
      h(Comparison, {
        sides,
        options: teamList.map((t) => ({ id: t.id, name: name(t) })),
        status: status.join(' '),
        loading: pending.length
          ? 'Loading ' + pending.map((s) => s.alias).join(' and ') + ' statistics…'
          : '',
        season: label(),
        meetings: recentMeetings(seasonGames, state.teamA, state.teamB),
        onSelect(index, id) {
          if (!team(id) || id === sides[1 - index].id) return;
          state[index ? 'teamB' : 'teamA'] = id;
          drawTeamComparison();
          if (!jobs.has('team:' + id)) teamFeed(id);
        },
        onSwap() {
          [state.teamA, state.teamB] = [state.teamB, state.teamA];
          drawTeamComparison();
        },
      })
    );
  }
  function renderTeams() {
    const root = sections.teams;
    if (!comparisonHost.isConnected || comparisonHost.dataset.season !== label()) {
      comparisonHost.dataset.season = label();
      title(
        'teams',
        'Team Analytics',
        'Team season averages, current rosters and recorded recent results.'
      );
      root.prepend(comparisonHost);
    }
    drawTeamComparison();
    root.querySelector('.api-team-grid')?.remove();
    const grid = E('div', 'api-team-grid'),
      rows = standingTeams();
    for (const t of teamList) {
      const box = card(name(t));
      box.prepend(media.avatar(t, 'team', true));
      const r = rows.find((s) => s.id === t.id),
        d = teamData.get(t.id);
      note(box, `${t.alias} · ${r ? `${r.wins} wins · ${r.losses} losses` : 'No record'}`);
      note(
        box,
        `Points scored: ${N(d?.own_record?.average?.points)} · Points allowed: ${N(d?.opponents?.average?.points)} points per game`
      );
      box.classList.add('api-team-select');
      box.dataset.teamCard = t.alias;
      box.tabIndex = 0;
      box.setAttribute('role', 'button');
      box.setAttribute('aria-label', 'View ' + name(t));
      box.onclick = () => showTeam(t.id);
      box.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          showTeam(t.id);
        }
      };
      box.append(E('span', 'api-link', 'View team →'));
      grid.append(tiltCard(box, brands.get(t.alias)?.primary));
    }
    root.append(grid);
  }
  async function showTeam(id) {
    if (!accountStore.get().user) {
      navigate('login');
      return;
    }
    const area = openDetail(name(team(id)), 'api-team-detail'),
      token = ++profileToken;
    const finish = (finishDetail = beginLoading(area, 'Loading current team profile…', {
      size: 'large',
    }));
    try {
      const [{ data }, schedule] = await Promise.all([
        api('roster', { team: id }),
        api('season-schedule', {}, true).catch(() => null),
      ]);
      if (token !== profileToken || !area.isConnected) return;
      area.replaceChildren();
      media.register(data, 'team');
      const box = card(name(data));
      const record = standingTeams().find((t) => t.id === id);
      if (record) {
        const achievement = E('div', 'achievement-tile');
        achievement.append(
          E('strong', '', `${record.wins ?? '—'} wins · ${record.losses ?? '—'} losses`),
          E(
            'p',
            '',
            `${label()} · Win percentage ${pct(record.win_pct)}. ${record.rank?.conference ? 'Conference rank ' + record.rank.conference + '.' : ''}`
          )
        );
        box.append(achievement);
      }
      box.prepend(media.avatar(data, 'team', true));
      if (window.CourtPersonal) box.append(CourtPersonal.followButton(data, 'teams'));
      note(
        box,
        `Current roster · Venue: ${data.venue?.name || 'Unavailable'} · Coaches: ${(data.coaches || []).map((c) => c.full_name || [c.first_name, c.last_name].join(' ')).join(', ') || 'Unavailable'}`
      );
      box.append(
        table(
          ['Player', 'Position', '#', 'Status'],
          (data.players || []).map((p) => [
            playerLink(p),
            p.primary_position || p.position,
            p.jersey_number,
            p.status,
          ])
        )
      );
      area.append(box);
      const recent = (schedule?.data.games || [])
        .filter(
          (g) => ['closed', 'complete'].includes(g.status) && (g.home.id === id || g.away.id === id)
        )
        .sort((a, b) => Date.parse(b.scheduled) - Date.parse(a.scheduled))
        .slice(0, 5);
      const games = card('Last five completed games · ' + label());
      if (recent.length)
        games.append(
          table(
            ['Date', 'Match', 'Score'],
            recent.map((g) => [
              new Date(g.scheduled).toLocaleDateString('en-US'),
              (() => {
                const n = E('span', 'nba-match-identities');
                n.append(
                  teamLabel(g.away, g.away.alias || g.away.name),
                  ' @ ',
                  teamLabel(g.home, g.home.alias || g.home.name)
                );
                return n;
              })(),
              `${g.away_points ?? '—'} – ${g.home_points ?? '—'}`,
            ])
          )
        );
      else note(games, 'No completed games returned for the selected season.');
      area.append(games);
    } catch (e) {
      if (token === profileToken && area.isConnected)
        area.replaceChildren(E('p', 'api-message', e.message));
    } finally {
      finish();
    }
  }
  let recentGames = [],
    recentStatus = null;
  const recentSelection = { id: null };
  let recentExpires = 0;
  function performanceProfile(name) {
    const match =
      [...pool.values()].find((p) => playerName(p) === name) ||
      leaders?.categories?.flatMap((c) => c.ranks || []).find((r) => playerName(r.player) === name)
        ?.player;
    return match ? () => showProfile(match.id) : null;
  }
  function drawPerformances() {
    const spot = document.getElementById('dashboard-performances');
    if (!spot) return;
    spot.replaceChildren(E('h3', '', "Today's Player"));
    spot.setAttribute('aria-busy', String(recentStatus === null));
    if (recentStatus === null) {
      spot.append(loader('Loading recent performances…'));
      return;
    }
    renderPerformances(spot, recentGames, recentStatus, recentSelection, performanceProfile);
  }
  async function loadPerformances() {
    const generation = version;
    try {
      const { data } = await api('recent-performances');
      if (generation !== version) return;
      recentGames = data.games;
      recentExpires =
        Date.now() + (recentGames.length && recentGames.every((g) => g.player) ? 600_000 : 60_000);
      recentStatus = '';
    } catch {
      if (generation !== version) return;
      recentExpires = Date.now() + 60_000;
      recentStatus = 'Recent game results are unavailable. Use Reload data to try again.';
    }
    drawPerformances();
  }
  function ensurePerformances() {
    if (recentExpires > Date.now() || jobs.has('recent-performances')) return;
    const currentJobs = jobs;
    currentJobs.set(
      'recent-performances',
      loadPerformances().finally(() => currentJobs.delete('recent-performances'))
    );
  }
  function renderDashboard() {
    const root = sections.dashboard;
    if (!root.querySelector('.editorial-hero')) {
      title(
        'dashboard',
        'Know the game. Follow the numbers.',
        'Official NBA feeds · choose the season above · current schedules and injuries shown separately.'
      );
      root.append(CourtStudio.hero(), CourtStudio.journey());
    } else {
      root.querySelector('.sectionhead .rp-kicker').textContent = 'SPORTRADAR NBA · ' + label();
      root
        .querySelectorAll(':scope > .api-two, :scope > .api-card')
        .forEach((node) => node.remove());
    }
    const grid = E('div', 'api-two');
    const leaderCard = card('League top 10');
    leaderCard.append(
      select(
        'Per-game category',
        [
          ['points', 'Points'],
          ['rebounds', 'Rebounds'],
          ['assists', 'Assists'],
          ['steals', 'Steals'],
          ['blocks', 'Blocks'],
          ['three_points_made', '3-pointers made'],
        ],
        state.leader,
        (v) => {
          state.leader = v;
          renderDashboard();
        }
      )
    );
    const cat = leaders?.categories?.find((c) => c.name === state.leader && c.type === 'average');
    if (cat?.ranks?.length)
      leaderCard.append(
        table(
          ['Rank', 'Player', 'Average'],
          cat.ranks.slice(0, 10).map((r) => [r.rank, playerLink(r.player), N(r.score)])
        )
      );
    else if (waiting('leaders')) leaderCard.append(loader('Loading league leaders…'));
    else note(leaderCard, 'No qualified leaders returned for this season/category.');
    leaderCard.setAttribute('aria-busy', String(waiting('leaders')));
    grid.append(leaderCard);
    const spot = card("Today's Player");
    spot.id = 'dashboard-performances';
    grid.append(spot);
    root.append(grid);
    drawPerformances();
    const sched = card('Upcoming games');
    sched.id = 'api-upcoming';
    root.append(sched);
    renderUpcoming();
    const injuryBox = card('Latest injury report');
    const list = injuries?.teams
      ?.flatMap((t) =>
        (t.players || []).flatMap((p) => (p.injuries || []).map((i) => ({ t, p, i })))
      )
      .sort((a, b) => String(b.i.update_date).localeCompare(String(a.i.update_date)))
      .slice(0, 10);
    if (list?.length)
      injuryBox.append(
        table(
          ['Player', 'Team', 'Status', 'Injury', 'Report date'],
          list.map(({ t, p, i }) => [
            playerLink(p),
            teamLabel(t, t.alias),
            i.status,
            i.desc,
            i.update_date,
          ])
        )
      );
    else if (accountStore.get().user && waiting('injuries'))
      injuryBox.append(loader('Loading injury report…'));
    else
      note(injuryBox, injuries ? 'No active injury entries returned.' : 'Injury feed unavailable.');
    injuryBox.setAttribute('aria-busy', String(!!accountStore.get().user && waiting('injuries')));
    root.append(injuryBox);
    window.dispatchEvent(new Event('court-data'));
  }
  let upcoming = [],
    scheduleError = null;
  function renderUpcoming() {
    const box = document.getElementById('api-upcoming');
    if (!box) return;
    box.replaceChildren(E('h3', '', 'Upcoming games · next 3 days'));
    if (upcoming.length)
      box.append(
        table(
          ['Tip-off · your local time', 'Away', 'Home', 'Status'],
          upcoming.map((g) => [
            formatTipOff(g.scheduled),
            teamLabel(g.away, g.away.alias || g.away.name),
            teamLabel(g.home, g.home.alias || g.home.name),
            g.status,
          ])
        )
      );
    box.setAttribute('aria-busy', String(scheduleError === null && !upcoming.length));
    if (scheduleError === null && !upcoming.length) box.append(loader('Loading upcoming games…'));
    else if (scheduleError) note(box, scheduleError);
  }
  async function loadUpcoming() {
    const generation = version;
    const now = new Date(),
      end = now.getTime() + 3 * 86400000;
    const withinThreeDays = (games) =>
      games
        .filter(
          (g) =>
            Date.parse(g.scheduled) >= now.getTime() &&
            Date.parse(g.scheduled) < end &&
            !['postponed', 'cancelled', 'closed', 'complete'].includes(g.status)
        )
        .sort((a, b) => Date.parse(a.scheduled) - Date.parse(b.scheduled));
    try {
      let games;
      let notice = '';
      try {
        const { data } = await api('upcoming');
        games = withinThreeDays(data.games);
        if (data.partial) notice = 'Some dates are temporarily unavailable.';
      } catch (error) {
        if (usesArchive) throw error;
        const season = now.getUTCFullYear() - Number(now.getUTCMonth() < 8);
        const { data } = await api('season-schedule', { season: String(season), stage: 'REG' });
        games = withinThreeDays(data.games || []);
      }
      if (generation !== version) return;
      scheduleError = notice;
      upcoming = games;
      if (!games.length && !scheduleError)
        scheduleError = 'No games are scheduled for the next three days.';
    } catch (e) {
      if (generation !== version) return;
      upcoming = [];
      scheduleError = e.message;
    }
    renderUpcoming();
    window.dispatchEvent(new Event('court-schedule'));
  }
  function duelPortrait(player) {
    const portrait = face(player);
    const image = portrait.querySelector('img');
    if (image) {
      image.onload = () => portrait.classList.add('is-loaded');
      image.loading = 'eager';
      image.onerror = () => {
        image.onerror = () => image.remove();
        image.src = image.src.replace('260x190', '1040x760');
      };
    }
    return portrait;
  }
  const duelHost = E('div', 'team-comparison player-comparison');
  const duelRoot = createRoot(duelHost);
  function renderDuel() {
    if (!duelHost.isConnected || duelHost.dataset.season !== label()) {
      duelHost.dataset.season = label();
      title(
        'duel',
        '1v1 Player Comparison',
        'Compare individual season averages from team games.'
      ).append(duelHost);
    }
    const options = poolItems().map(([id, name]) => {
      const player = pool.get(id);
      const detail = [badges(player), player.primary_position || player.position]
        .filter(Boolean)
        .join(' · ');
      return { id, name, detail, avatar: () => media.avatar(player) };
    });
    if (options.length < 2) {
      const unavailable = hierarchyFailed || (teamList.length && completed === teamList.length);
      duelRoot.render(
        unavailable
          ? h(
              'p',
              { className: 'api-message', role: 'status' },
              'Two players with season data are required. Try another season or reload data.'
            )
          : h(LoadingIndicator, { message: 'Loading player statistics…' })
      );
      return;
    }
    if (!pool.has(state.duel[0])) state.duel[0] = options[0].id;
    if (!pool.has(state.duel[1]) || state.duel[1] === state.duel[0])
      state.duel[1] = options.find((option) => option.id !== state.duel[0]).id;

    const sides = state.duel.map((id, index) => {
      const player = pool.get(id);
      const club = team([...player.records.keys()].at(-1));
      const color =
        brands.get(club?.alias)?.primary ||
        club?.team_colors?.find((c) => c.type === 'primary')?.hex_color;
      const fullName = playerName(player);
      const record = [
        player.primary_position || player.position,
        Number.isFinite(player.total.games_played) && player.total.games_played + ' GP',
      ]
        .filter(Boolean)
        .join(' · ');
      return {
        id,
        name: fullName,
        shortName: fullName,
        alias: player.last_name || fullName.split(' ').at(-1),
        teamAlias: club?.alias,
        club: badges(player),
        record,
        values: playerValues(player),
        color: /^#[a-f0-9]{6}$/i.test(color) ? color : index ? 'var(--blue)' : 'var(--red)',
        logo: () => duelPortrait(player),
        onOpen: () => showProfile(id),
      };
    });
    if (sides[0].alias === sides[1].alias) {
      sides.forEach((side, i) => {
        side.alias = 'Player ' + (i ? 'B' : 'A');
      });
    }
    matchupColors(sides);
    duelRoot.render(
      h(Comparison, {
        kind: 'player',
        sides,
        options,
        season: label(),
        onSelect(index, id) {
          if (!pool.has(id) || state.duel[1 - index] === id) return;
          state.duel[index] = id;
          renderDuel();
        },
        onSwap() {
          state.duel.reverse();
          renderDuel();
        },
      })
    );
  }
  let unmountLineup;
  function renderLineup() {
    if (unmountLineup || (directoryPending() && sections.compare.querySelector('.dribble'))) return;
    const root = title('compare', '5v5 Comparison', 'Select a jersey to change a player.');
    if (directoryPending()) {
      root.append(loader('Loading lineups…'));
      return;
    }
    if (!pool.size) return message(root, 'Player data unavailable. Use Reload data to retry.');
    unmountLineup = mountLineup(root, state, pool, teamItems(), playerName);
  }
  function closeLineup() {
    unmountLineup?.();
    unmountLineup = null;
  }
  function renderPredict() {
    const root = title(
      'predict',
      'Player Projections',
      'A transparent baseline from actual season averages, adjusted for opponent points allowed.'
    );
    const items = poolItems();
    if (!items.length) {
      if (directoryPending()) root.append(loader('Loading predictions…'));
      else message(root, 'Player data unavailable. Use Reload data to retry.');
      return;
    }
    if (!pool.has(state.predictPlayer)) state.predictPlayer = items[0][0];
    state.opponent ||= teamList[0]?.id;
    const c = card('Choose a matchup');
    c.append(
      select('Player', items, state.predictPlayer, (v) => {
        state.predictPlayer = v;
        renderPredict();
      }),
      select('Opponent', teamItems(), state.opponent, (v) => {
        state.opponent = v;
        renderPredict();
      })
    );
    root.append(c);
    const p = pool.get(state.predictPlayer),
      opp = teamData.get(state.opponent),
      league = standingTeams().filter((t) => Number.isFinite(t.points_against)),
      mean = league.length
        ? league.reduce((s, t) => s + t.points_against, 0) / league.length
        : null,
      allowed = opp?.opponents?.average?.points,
      factor = mean && allowed ? Math.max(0.85, Math.min(1.15, allowed / mean)) : null;
    const box = card('Estimated per-game output');
    if (
      factor === null &&
      (waiting('standings') || (!opp && !missingTeams.has(state.opponent) && directoryPending()))
    ) {
      box.append(loader('Loading matchup data…'));
    } else if (factor === null) {
      note(box, 'Opponent or league data is unavailable. Projection cannot be calculated.');
    } else {
      const rows = metrics.map(([k, l]) => [
        l,
        N(p.average?.[k]),
        N(
          Number.isFinite(p.average?.[k])
            ? p.average[k] *
                (new Set([
                  'points',
                  'three_points_made',
                  'two_points_made',
                  'free_throws_made',
                ]).has(k)
                  ? factor
                  : 1)
            : null
        ),
      ]);
      box.append(table(['Statistic', 'Season average', 'Estimate'], rows));
      note(
        box,
        `Scoring multiplier: opponent points allowed (${N(allowed)}) ÷ mean team points allowed (${N(mean)}), limited to 0.85–1.15. Shooting makes use the same multiplier; other statistics retain the season average. Not trained or validated; no injury or lineup adjustment.`
      );
      note(
        box,
        `Sample: ${p.total?.games_played ?? '—'} games · ${label()}. This is an exploratory estimate, not an official prediction.`
      );
    }
    root.append(box);
    syncProgress();
  }
  const renderers = {
    dashboard: renderDashboard,
    players: renderPlayers,
    teams: renderTeams,
    standings: renderStandings,
    compare: renderLineup,
    duel: renderDuel,
    predict: renderPredict,
  };
  const directoryViews = new Set(['players', 'teams', 'duel', 'compare', 'predict']);
  // Jobs remain cached after settlement. Track completion separately so rejected
  // and empty feeds never look like a request that is still in progress.
  const settled = new Set();
  const waiting = (key) => !settled.has(key);
  const directoryPending = () =>
    !hierarchyFailed && (!teamList.length || completed < teamList.length);
  function favoritesPending() {
    const prefs = window.CourtPersonal?.favorites();
    if (!prefs || !accountStore.get().user || activeView() !== 'dashboard') return false;
    const pending = (key) => jobs.has(key) && waiting(key);
    return (
      prefs.teams.some((t) => pending('team:' + t.id) || pending('standings')) ||
      prefs.players.some(
        (p) =>
          !pool.has(p.id) &&
          (usesArchive ? directoryPending() : pending('profile:' + year + ':' + stage + ':' + p.id))
      )
    );
  }
  const progress = E('span', 'dribble-slot');
  loading.after(progress);
  function syncProgress() {
    const id = activeView();
    if (id && id !== 'dashboard') {
      const busy = directoryViews.has(id)
        ? directoryPending()
        : id === 'standings' && waiting('standings');
      sections[id].setAttribute('aria-busy', String(busy));
    }
    const partial =
      directoryViews.has(id) &&
      directoryPending() &&
      (id === 'teams'
        ? teamList.length && !comparisonHost.querySelector('.dribble')
        : pool.size >= (id === 'duel' ? 2 : 1));
    const show = !!partial && !refresh.disabled && !sections[id]?.querySelector('.dribble');
    if (show && !progress.firstChild)
      progress.append(loader('Loading more statistics…', { size: 'small', variant: 'inline' }));
    if (!show) progress.replaceChildren();
    progress.setAttribute('aria-busy', String(show));
  }
  let favoritePlayers = new Map();
  let jobs = new Map(),
    directoryTask = null,
    ready = false;
  const activeView = () =>
    Object.keys(sections).find((id) => sections[id].classList.contains('active'));
  function renderVisible() {
    const id = activeView();
    if (id) {
      const input = document.activeElement;
      const preserve = id === 'players' && input.matches('#players .api-toolbar input');
      const selection = preserve && [input.selectionStart, input.selectionEnd];
      renderers[id]();
      if (preserve) {
        const next = sections.players.querySelector('.api-toolbar input');
        next.focus({ preventScroll: true });
        next.setSelectionRange(...selection);
      }
    }
    syncProgress();
    if (id !== 'dashboard') window.dispatchEvent(new Event('court-data'));
  }
  function once(key, read, apply) {
    if (jobs.has(key)) return jobs.get(key);
    const generation = version;
    const task = read()
      .then((result) => {
        if (generation === version) apply(result.data);
      })
      .catch((error) => {
        if (generation === version) {
          loading.textContent = error.message;
          if (key === 'leaders') leaders = null;
          if (key === 'standings') standings = null;
          if (key === 'injuries') injuries = null;
        }
      })
      .finally(() => {
        if (generation === version) settled.add(key);
      });
    jobs.set(key, task);
    return task;
  }
  function hierarchy() {
    return once(
      'hierarchy',
      () => api('hierarchy'),
      (data) => {
        teamList = (data.conferences || [])
          .flatMap((c) => (c.divisions || []).flatMap((d) => d.teams || []))
          .filter((t) => t.alias)
          .sort((a, b) => name(a).localeCompare(name(b)));
        teamList.forEach((t) => media.register(t, 'team'));
      }
    );
  }
  function standingsFeed() {
    return once(
      'standings',
      () => api('standings', {}, true),
      (data) => {
        standings = data;
      }
    );
  }
  function injuriesFeed() {
    return once(
      'injuries',
      () => api('injuries'),
      (data) => {
        injuries = data;
      }
    );
  }
  function needsDirectory() {
    if (document.hidden) return false;
    return (
      directoryViews.has(activeView()) ||
      window.CourtPersonal?.browsingPlayers() ||
      (usesArchive &&
        activeView() === 'dashboard' &&
        window.CourtPersonal?.favorites().players.length)
    );
  }
  function teamFeed(id) {
    return once(
      'team:' + id,
      async () => {
        const generation = version;
        try {
          return await api('team-stats', { team: id }, true);
        } catch (error) {
          if (generation === version) {
            failed++;
            completed++;
            missingTeams.add(id);
          }
          throw error;
        }
      },
      (data) => {
        mergeStats(data);
        completed++;
      }
    ).finally(() => {
      if (activeView() === 'teams' && [state.teamA, state.teamB].includes(id)) {
        drawTeamComparison();
        syncProgress();
      }
    });
  }
  async function loadDirectory(generation) {
    await hierarchy();
    if (generation !== version) return;
    hierarchyFailed = teamList.length < 2;
    renderVisible();
    // Prioritize the selected pair when the season changes, using the directory's shared jobs.
    if (activeView() === 'teams' && !hierarchyFailed) {
      for (const id of [state.teamA, state.teamB]) {
        if (!jobs.has('team:' + id)) teamFeed(id);
      }
    }
    for (const t of teamList) {
      if (generation !== version || !needsDirectory()) return;
      if (teamData.has(t.id) || missingTeams.has(t.id)) continue;
      await (jobs.get('team:' + t.id) || teamFeed(t.id));
      if (generation !== version) return;
      loading.textContent =
        label() +
        ' · ' +
        completed +
        '/' +
        teamList.length +
        ' team feeds · ' +
        pool.size +
        ' players' +
        (failed ? ' · ' + failed + ' unavailable' : '');
      if (completed === 1 || completed % 5 === 0 || completed === teamList.length) renderVisible();
      else syncProgress();
    }
  }
  function ensureDirectory() {
    if (!ready || !accountStore.get().user || directoryTask) return;
    const generation = version;
    directoryTask = loadDirectory(generation).finally(() => {
      if (generation !== version) return;
      directoryTask = null;
      syncProgress();
      window.dispatchEvent(new Event('court-data'));
    });
  }
  // All three consumers share the same season jobs and the existing KV-backed NBA client.
  function leadersFeed() {
    return once(
      'leaders',
      () => api('leaders', {}, true),
      (data) => {
        leaders = data;
        for (const category of data.categories || []) {
          for (const row of category.ranks || []) {
            if (row.player?.id && row.average) leaderStats.set(row.player.id, row);
          }
        }
      }
    );
  }
  function seasonProfile(id) {
    return once(
      'profile:' + year + ':' + stage + ':' + id,
      () => api('profile', { player: id }),
      (player) => {
        const season = player.seasons?.find((s) => String(s.year) === year && s.type === stage);
        favoritePlayers.set(player.id, { ...player, ...combine(season?.teams || []) });
      }
    );
  }
  // This index belongs to a single year/stage and is reset synchronously in boot().
  const leaderStats = new Map();
  function spotlightData(player) {
    const profile = favoritePlayers.get(player.id);
    const row = leaderStats.get(player.id);
    const currentTeam =
      profile?.team?.id ||
      injuries?.teams?.find((t) => t.players?.some((p) => p.id === player.id))?.id;
    const now = new Date();
    const current = Number(year) === now.getUTCFullYear() - Number(now.getUTCMonth() < 8);
    const moved = currentTeam
      ? currentTeam !== player.teamId
      : current && row?.teams?.length === 1 && row.teams[0].id !== player.teamId;
    const loaded = pool.get(player.id);
    // A partial directory can omit other teams a traded player represented that season.
    const complete = teamList.length && completed === teamList.length && !failed;
    const stats = row || (profile?.total?.games_played ? profile : complete ? loaded : null);
    return { moved, average: stats?.total?.games_played === 0 ? null : stats?.average };
  }
  async function ensureSpotlight(player) {
    if (!ready || !accountStore.get().user || activeView() !== 'dashboard') return;
    const generation = version;
    const record = standingsFeed();
    await leadersFeed();
    if (
      version !== generation ||
      document.documentElement.dataset.club !== player.alias ||
      activeView() !== 'dashboard'
    )
      return;
    const { moved, average } = spotlightData(player);
    if (!usesArchive && !moved && year >= player.debut && !average) await seasonProfile(player.id);
    await record;
  }
  async function loadView(id) {
    if (!ready || !id) return;
    const generation = version;
    const signed = !!accountStore.get().user;
    const tasks = [];
    if (id === 'dashboard') {
      tasks.push(leadersFeed());
      ensurePerformances();
      if (!jobs.has('upcoming')) jobs.set('upcoming', loadUpcoming());
      if (signed) tasks.push(injuriesFeed());
      if (signed) {
        const favorites = window.CourtPersonal?.favorites();
        if (favorites?.teams.length)
          tasks.push(hierarchy(), standingsFeed(), ...favorites.teams.map((t) => teamFeed(t.id)));
        for (const saved of favorites?.players || []) {
          if (usesArchive || pool.has(saved.id)) continue;
          tasks.push(seasonProfile(saved.id));
        }
      }
    }
    if (signed && ['teams', 'standings', 'predict'].includes(id)) tasks.push(standingsFeed());
    if (signed && id === 'teams') {
      tasks.push(
        once(
          'meetings',
          () => api('season-schedule', {}, true).catch(() => ({ data: null })),
          (data) => {
            seasonGames = data?.games || [];
          }
        )
      );
    }
    if (signed && needsDirectory()) ensureDirectory();
    if (id === 'dashboard' && favoritesPending()) window.dispatchEvent(new Event('court-data'));
    // Render as each feed settles, even when an earlier sibling is still pending.
    await Promise.all(
      tasks.map(async (task) => {
        await task;
        if (generation === version && id === activeView()) renderVisible();
      })
    );
  }
  function boot(refreshing = false) {
    settled.clear();
    leaderStats.clear();
    seasonGames = [];
    missingTeams.clear();
    hierarchyFailed = false;
    version++;
    jobs = new Map();
    directoryTask = null;
    favoritePlayers = new Map();
    pool = new Map();
    teamData = new Map();
    teamList = [];
    completed = failed = 0;
    recentExpires = 0;
    if (!refreshing) {
      recentGames = [];
      recentStatus = null;
      standings = leaders = injuries = null;
    }
    closeLineup();
    sections.compare.replaceChildren();
    if (!refreshing) state.lineups = null;
    profileToken++;
    closeDetail();
    ready = true;
    loading.textContent = label() + (usesArchive ? ' · archived data' : '');
    renderVisible();
    return loadView(activeView());
  }
  for (const [id, root] of Object.entries(sections))
    new MutationObserver(() => {
      if (root.classList.contains('active')) {
        renderers[id]();
        loadView(id);
      } else {
        root.setAttribute('aria-busy', 'false');
        if (id === 'compare') closeLineup();
        if (detailDialog.open) closeDetail();
      }
      syncProgress();
    }).observe(root, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ready && activeView() === 'dashboard') ensurePerformances();
    if (needsDirectory()) ensureDirectory();
  });
  async function exploreTeam(alias) {
    if (!accountStore.get().user) return navigate('login');
    const generation = version;
    const view = activeView();
    if (!teamList.length) await hierarchy();
    if (
      view !== activeView() ||
      generation !== version ||
      document.documentElement.dataset.club !== alias
    )
      return;
    const selected = teamList.find((t) => t.alias === alias);
    if (selected) return showTeam(selected.id);
    navigate('teams');
  }
  window.CourtData = {
    exploreTeam,
    spotlightData,
    ensureSpotlight,
    showPlayer: showProfile,
    showTeam,
    ensureDirectory,
    refreshFavorites: () => loadView(activeView()),
    snapshot: () => ({
      year,
      stage,
      version,
      directoryPending: directoryPending(),
      favoritesPending: favoritesPending(),
      players: [...new Map([...favoritePlayers, ...pool]).values()],
      teams: teamList,
      teamData,
      upcoming,
      standings: standingTeams(),
      season: label(),
      completed,
      total: teamList.length,
    }),
  };
  window.NBAPlatformModel = { combine, rating };
  (async () => {
    try {
      const availability = await api('availability');
      if (!availability.live && availability.archiveSeason) {
        usesArchive = true;
        year = availability.archiveSeason;
        stage = 'REG';
        yearSelect.value = year;
        stageSelect.value = stage;
      }
    } catch {}
    boot();
  })();
  navigate(
    [
      'dashboard',
      'players',
      'teams',
      'compare',
      'duel',
      'predict',
      'standings',
      'membership',
      'account',
      'login',
      'signup',
      'replays',
      'live',
    ].includes(location.hash.slice(1))
      ? location.hash.slice(1)
      : document.querySelector('#live.active,#replays.active')?.id || 'dashboard'
  );
})();
