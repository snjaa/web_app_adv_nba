import { NBAIdentity } from '../../shell/nba-identity.js';
import { CourtStudio } from '../../shell/studio.js';
import { combine, rating } from './statistics.js';
import { latestCompletedGames, topPerformance } from './recent-performances.js';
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
    seasonGames = [],
    pool = new Map(),
    teamData = new Map(),
    completed = 0,
    failed = 0,
    profileToken = 0;
  const api = createNBAClient(() => ({ season: year, stage }));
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
  const loading = E('span', 'api-loading', 'Connecting…');
  guide.append(yearSelect, stageSelect, loading);
  const refresh = E('button', 'pillbtn', 'Reload data');
  refresh.onclick = () => {
    api.clear();
    loadHomeSchedule();
    boot();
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
      'Улирлын мэдээлэл нэг цаг хүртэл хадгалагдана. Шууд тоглолт нээлттэй үед 30 секунд тутам шинэчилнэ. Дээрх сонголтоор улирлаа солиорой.'
    );
  const state = {
    query: '',
    team: 'all',
    position: 'all',
    leader: 'points',
    teamA: '',
    teamB: '',
    lineups: [[], []],
    duel: ['', ''],
    predictPlayer: '',
    opponent: '',
    draftTeam: '',
    draftPlayer: '',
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
  const careerPanelId = 'api-career-stat';
  const seasonName = (year) => `${year}–${String(Number(year) + 1).slice(-2)}`;
  const svgElement = (tag, attributes = {}, text) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  };

  function careerChart(seasons, format, percentage) {
    const width = Math.max(440, 86 + (seasons.length - 1) * 56);
    const left = 48,
      right = width - 36,
      top = 14,
      bottom = 163;
    const max = percentage
      ? 1
      : Math.max(4, Math.ceil(Math.max(...seasons.map((s) => s.value ?? 0)) / 4) * 4);
    const y = (value) => bottom - (value / max) * (bottom - top);
    const gap = (right - left) / Math.max(1, seasons.length - 1);
    const x = (i) => (seasons.length === 1 ? (left + right) / 2 : left + gap * i);
    const svg = svgElement('svg', { viewBox: `0 0 ${width} 192`, 'aria-hidden': 'true' });
    svg.style.minWidth = width + 'px';
    for (let i = 0; i <= 4; i++) {
      const value = (max * i) / 4;
      const tick = y(value);
      svg.append(
        svgElement('line', {
          x1: left,
          x2: right,
          y1: tick,
          y2: tick,
          class: 'api-career-gridline',
        }),
        svgElement(
          'text',
          { x: left - 8, y: tick + 4, 'text-anchor': 'end' },
          percentage ? `${value * 100}%` : value
        )
      );
    }
    const path = [];
    const points = [];
    seasons.forEach(({ year, value }, i) => {
      const cx = x(i);
      svg.append(
        svgElement('text', { x: cx, y: bottom + 20, 'text-anchor': 'middle' }, seasonName(year))
      );
      if (!Number.isFinite(value)) return;
      const cy = y(value);
      path.push(`${i && Number.isFinite(seasons[i - 1].value) ? 'L' : 'M'}${cx},${cy}`);
      const point = svgElement('circle', { cx, cy, r: 4, class: 'api-career-point' });
      point.append(svgElement('title', {}, `${seasonName(year)} · ${format(value)}`));
      points.push(point);
    });
    svg.append(svgElement('path', { d: path.join(' '), class: 'api-career-line' }), ...points);
    return svg;
  }

  function profileSeasonStats(seasons) {
    const section = card('Season averages · ' + label());
    const stageSeasons = seasons.filter((s) => s.type === stage).sort((a, b) => a.year - b.year);
    const current = stageSeasons.find((s) => String(s.year) === year)?.stat || combine([]);
    const panel = E('section', 'api-career-stat');
    panel.id = careerPanelId;
    panel.hidden = true;
    let activeButton;

    function hideChart() {
      panel.hidden = true;
      activeButton.setAttribute('aria-expanded', 'false');
      activeButton.focus();
      activeButton = undefined;
    }

    function chartButton(statLabel, read, format, percentage = false) {
      const toggle = button(
        '',
        () => {
          if (activeButton === toggle) {
            hideChart();
            return;
          }
          activeButton?.setAttribute('aria-expanded', 'false');
          activeButton = toggle;
          toggle.setAttribute('aria-expanded', 'true');

          const heading = E('h4', '', `${statLabel} · Карьерын улирлууд · ${stage}`);
          heading.tabIndex = -1;
          const header = E('div', 'api-career-heading');
          header.append(heading, button('Хаах', hideChart, 'pillbtn'));
          panel.replaceChildren(header);
          const series = stageSeasons.map(({ year, stat }) => ({ year, value: read(stat) }));
          if (series.some((s) => Number.isFinite(s.value))) {
            const plot = E('div', 'api-career-plot');
            plot.tabIndex = 0;
            plot.setAttribute('role', 'region');
            plot.setAttribute('aria-label', 'Карьерын график');
            plot.append(careerChart(series, format, percentage));
            const values = E('details', 'api-career-values');
            values.append(
              E('summary', '', 'Улирал бүрийн утга'),
              table(
                ['Улирал', statLabel],
                series.map((s) => [seasonName(s.year), format(s.value)])
              )
            );
            panel.append(plot, values);
          } else {
            message(panel, 'Энэ үзүүлэлтийн улирлын мэдээлэл алга.');
          }
          panel.hidden = false;
          heading.focus({ preventScroll: true });
          panel.scrollIntoView({ block: 'nearest' });
        },
        'api-stat-chart-button'
      );
      const title = `${statLabel} · Карьерын график`;
      toggle.title = title;
      toggle.setAttribute('aria-label', title);
      toggle.setAttribute('aria-controls', careerPanelId);
      toggle.setAttribute('aria-expanded', 'false');
      const icon = svgElement('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' });
      icon.append(svgElement('path', { d: 'M3 3v14h14M5.5 12.5l3-3 3 2 5-6' }));
      toggle.append(icon);
      return toggle;
    }

    const items = metrics.map(([key, abbreviation]) => {
      const statLabel = CourtStudio.statLabel(key) + ' · ' + abbreviation;
      const read = (stat) => stat.average[key];
      return {
        key,
        label: statLabel,
        value: N(read(current)),
        action: chartButton(statLabel, read, N),
      };
    });
    const grid = CourtUI.element(CourtUI.StatGrid, { items });
    const totalMetrics = [
      ['field_goals_pct', 'FG%'],
      ['two_points_pct', '2PT%'],
      ['three_points_pct', '3PT%'],
      ['free_throws_pct', 'FT%'],
      ['games_played', 'Games'],
    ];
    const totals = totalMetrics.map(([key, statLabel]) => {
      const read = (stat) => stat.total[key];
      const percentage = key.endsWith('_pct');
      const format = percentage ? pct : (value) => value ?? '—';
      const row = E('div', 'api-stat-value');
      row.append(
        E('span', '', format(read(current))),
        chartButton(statLabel, read, format, percentage)
      );
      return row;
    });
    section.append(
      grid,
      table(
        totalMetrics.map(([, statLabel]) => statLabel),
        [totals]
      ),
      panel
    );
    return section;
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
  function face(p) {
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
      img.src = `https://cdn.nba.com/headshots/nba/latest/260x190/${p.reference}.png`;
      img.alt = playerName(p);
      img.loading = 'lazy';
      img.onerror = () => img.remove();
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
    closeTimer;
  function closeDetail() {
    if (!detailDialog.open) return;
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
      ps.forEach((p) => grid.append(playerCard(p)));
      if (!ps.length)
        message(
          grid,
          completed < teamList.length
            ? 'Players will appear as team feeds load.'
            : 'No matching player data.'
        );
    }
    draw();
  }
  async function showProfile(id) {
    if (!accountStore.get().user) {
      navigate('login');
      return;
    }
    const area = openDetail(
        playerName(pool.get(id)) === 'Player' ? 'Player profile' : playerName(pool.get(id)),
        'api-profile'
      ),
      token = ++profileToken;
    area.replaceChildren(E('p', 'api-message', 'Loading player profile…'));
    try {
      const r = await api('profile', { player: id });
      if (token !== profileToken || !area.isConnected) return;
      const p = r.data;
      media.register(p);
      document.getElementById('api-detail-title').textContent = playerName(p);
      area.replaceChildren();
      const hero = card(playerName(p));
      hero.classList.add('api-profile-hero');
      hero.prepend(face(p));
      if (window.CourtPersonal) hero.append(CourtPersonal.followButton(p, 'players'));
      if (p.team) hero.append(teamLabel(p.team));
      const age = p.birthdate
        ? Math.floor((Date.now() - Date.parse(p.birthdate)) / 31557600000)
        : null;
      note(
        hero,
        `${name(p.team)} · ${p.primary_position || p.position || '—'} · Age ${age ?? '—'} · ${p.height ? Math.round(p.height * 2.54) + ' см' : 'Height unavailable'} · ${p.weight ? Math.round(p.weight * 0.453592) + ' кг' : 'Weight unavailable'}`
      );
      note(
        hero,
        `Draft: ${p.draft?.year || 'Not supplied'} · Round ${p.draft?.round || '—'}, pick ${p.draft?.pick || '—'} · Rookie year ${p.rookie_year || '—'}`
      );
      note(
        hero,
        `Current roster status: ${p.status || 'Unavailable'} · Profile updated ${p.updated ? new Date(p.updated).toLocaleDateString() : 'not supplied'}`
      );
      area.append(hero);
      const seasons = (p.seasons || []).map((season) => {
        const teams = season.teams || [];
        return { ...season, teams, stat: combine(teams) };
      });
      area.append(profileSeasonStats(seasons));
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
        'Төлөвийг ойлгох нь: Out — тоглохгүй; Doubtful — тоглох магадлал бага; Questionable — оролцох эсэх тодорхойгүй; Day To Day — өдөр бүр үнэлнэ. Эцсийн шийдвэр шинэчлэгдэж болно.'
      );
      area.append(injury);
      const career = seasons.filter((s) => s.type === 'REG').sort((a, b) => b.year - a.year);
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
          E('span', 'eyebrow', 'ӨӨРИЙН АМЖИЛТ'),
          E(
            'strong',
            '',
            qualifying[0].year + ' · ' + N(qualifying[0].stat.average.points) + ' оноо / тоглолт'
          ),
          E(
            'p',
            '',
            '20-иос доошгүй тоглолттой улирлуудаас хамгийн өндөр онооны дундаж. Аваргын цол эсвэл шагналын жагсаалт биш.'
          )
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
          ? `Salary field reported by API: $${Number(p.salary).toLocaleString()}. The feed does not specify its contract term here.`
          : 'Salary not supplied by this profile.'
      );
      note(
        extra,
        'Historical contract terms, awards, shot-zone tracking and highlight videos are not supplied by these connected feeds.'
      );
      area.append(extra);
    } catch (e) {
      if (token === profileToken && area.isConnected)
        area.replaceChildren(E('p', 'api-message', e.message));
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
      message(root, 'Standings unavailable or loading for this season.');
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
  function renderTeams() {
    const root = title(
      'teams',
      'Team Analytics',
      'Team season averages, current rosters and recorded recent results.'
    );
    const grid = E('div', 'api-team-grid'),
      rows = standingTeams();
    for (const t of teamList) {
      const box = card(name(t));
      box.prepend(media.avatar(t, 'team', true));
      const r = rows.find((s) => s.id === t.id),
        d = teamData.get(t.id);
      note(box, `${t.alias} · ${r ? `${r.wins} хожил · ${r.losses} хожигдол` : 'Бүртгэл алга'}`);
      note(
        box,
        `Авдаг: ${N(d?.own_record?.average?.points)} · Алддаг: ${N(d?.opponents?.average?.points)} оноо / тоглолт`
      );
      box.classList.add('api-team-select');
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
      grid.append(box);
    }
    root.append(grid);
    const comparison = card('Compare teams');
    state.teamA ||= teamList[0]?.id;
    state.teamB ||= teamList[1]?.id;
    comparison.append(
      select('Team A', teamItems(), state.teamA, (v) => {
        state.teamA = v;
        renderTeams();
      }),
      select('Team B', teamItems(), state.teamB, (v) => {
        state.teamB = v;
        renderTeams();
      })
    );
    const a = teamData.get(state.teamA),
      b = teamData.get(state.teamB);
    comparison.append(
      CourtStudio.compare(
        a?.own_record?.average,
        b?.own_record?.average,
        name(team(state.teamA)),
        name(team(state.teamB))
      )
    );
    root.prepend(comparison);
  }
  async function showTeam(id) {
    if (!accountStore.get().user) {
      navigate('login');
      return;
    }
    const area = openDetail(name(team(id)), 'api-team-detail'),
      token = ++profileToken;
    area.replaceChildren(E('p', 'api-message', 'Loading current team profile…'));
    try {
      const { data } = await api('roster', { team: id });
      if (token !== profileToken || !area.isConnected) return;
      area.replaceChildren();
      media.register(data, 'team');
      const box = card(name(data));
      const record = standingTeams().find((t) => t.id === id);
      if (record) {
        const achievement = E('div', 'achievement-tile');
        achievement.append(
          E('strong', '', `${record.wins ?? '—'} хожил · ${record.losses ?? '—'} хожигдол`),
          E(
            'p',
            '',
            `${label()} · Хожлын хувь ${pct(record.win_pct)}. ${record.rank?.conference ? 'Бүсдээ ' + record.rank.conference + '-р байр.' : ''}`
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
      const recent = seasonGames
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
              new Date(g.scheduled).toLocaleDateString(),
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
    }
  }
  function renderDashboard() {
    const root = title(
      'dashboard',
      'Know the game. Follow the numbers.',
      'Official NBA feeds · choose the season above · current schedules and injuries shown separately.'
    );
    root.append(CourtStudio.hero(), CourtStudio.journey());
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
    else note(leaderCard, 'No qualified leaders returned for this season/category.');
    grid.append(leaderCard);
    grid.append(todaySpot);
    root.append(grid);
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
    else
      note(injuryBox, injuries ? 'No active injury entries returned.' : 'Injury feed unavailable.');
    root.append(injuryBox);
    window.dispatchEvent(new Event('court-data'));
  }
  const todaySpot = card("Today's Player");
  const performanceList = E('ul', 'api-performance-list');
  const performanceStatus = E('p', 'secinfo');
  performanceStatus.setAttribute('role', 'status');
  todaySpot.append(
    E('p', 'secinfo', 'Top performers from the last 3 NBA games'),
    performanceStatus,
    performanceList
  );

  function performanceCard(game, performance) {
    const row = E('li', 'api-performance');
    const match = [game.away, game.home].map((team) => team?.alias || team?.name);
    const date = new Date(game.scheduled).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'Asia/Ulaanbaatar',
    });
    const info = E('div', 'api-performance-info');
    info.append(E('span', 'api-performance-game', `${match.join(' @ ')} · ${date}`));
    row.append(info);
    if (!performance) {
      info.append(E('span', 'api-performance-game', 'Player stats unavailable'));
      return row;
    }

    const { player, team, featured, supporting } = performance;
    const link = button('', () => showProfile(player.id), 'api-link api-performance-player');
    link.append(media.avatar(player), E('span', '', playerName(player)));
    info.append(link);
    const totals = E('div', 'api-performance-totals');
    for (const text of [
      team.alias,
      ...supporting.map(({ value, label }) => `${value} ${label}`),
    ].filter(Boolean))
      totals.append(E('span', '', text));
    info.append(totals);

    const highlight = E('div', 'api-performance-highlight');
    const motion = E('span', `api-performance-motion is-${featured.motion}`);
    motion.setAttribute('aria-hidden', 'true');
    motion.append(E('span', 'api-performance-target'), E('span', 'api-performance-ball'));
    const stat = E('span', 'api-performance-stat');
    stat.append(E('strong', '', featured.value), E('small', '', featured.name));
    const court = E('span', 'api-performance-court');
    court.append(motion);
    highlight.append(court, stat);
    row.append(highlight);
    return row;
  }

  let upcoming = [],
    scheduleError = 'Loading upcoming games…',
    homeScheduleVersion = 0;
  function renderUpcoming() {
    const box = document.getElementById('api-upcoming');
    if (!box) return;
    box.replaceChildren(E('h3', '', 'Upcoming games · next 7 days'));
    if (upcoming.length)
      box.append(
        table(
          ['Tip-off · local time', 'Away', 'Home', 'Status'],
          upcoming.map((g) => [
            new Date(g.scheduled).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar' }),
            teamLabel(g.away, g.away.alias || g.away.name),
            teamLabel(g.home, g.home.alias || g.home.name),
            g.status,
          ])
        )
      );
    else note(box, scheduleError);
  }
  async function loadHomeSchedule() {
    const requestVersion = ++homeScheduleVersion;
    const now = new Date();
    const month = now.getUTCMonth() + 1;
    const season = now.getUTCFullYear() - (month < 9 ? 1 : 0);
    const fetchSchedule = async (stage, year = season) => {
      const { data } = await api('season-schedule', { season: String(year), stage });
      return data.games || [];
    };
    performanceStatus.hidden = false;
    performanceStatus.textContent = 'Loading recent game stats…';
    performanceList.replaceChildren();

    let regular;
    try {
      regular = await fetchSchedule('REG');
      if (requestVersion !== homeScheduleVersion) return;
      upcoming = regular
        .filter(
          (g) => Date.parse(g.scheduled) >= +now && Date.parse(g.scheduled) < +now + 7 * 86400000
        )
        .sort((a, b) => Date.parse(a.scheduled) - Date.parse(b.scheduled));
      scheduleError = 'No upcoming regular-season games returned for the next seven days.';
    } catch (e) {
      if (requestVersion !== homeScheduleVersion) return;
      upcoming = [];
      scheduleError = e.message;
      renderUpcoming();
      performanceStatus.textContent = 'Game schedule unavailable. ' + e.message;
      return;
    }
    renderUpcoming();

    try {
      const games = [...regular];
      const stages = [];
      if (month >= 4 && month <= 8) stages.push('PST', 'PIT');
      if (month === 9 || month === 10) stages.push('PRE');
      if (month === 12) stages.push('IST');
      const otherSchedules = await Promise.allSettled(stages.map((stage) => fetchSchedule(stage)));
      if (requestVersion !== homeScheduleVersion) return;
      for (const result of otherSchedules) {
        if (result.status === 'fulfilled') games.push(...result.value);
      }
      if (latestCompletedGames(games).length < 3 && month >= 9 && month <= 10)
        games.push(...(await fetchSchedule('PST', season - 1)));
      if (requestVersion !== homeScheduleVersion) return;

      const recent = latestCompletedGames(games);
      const summaries = await Promise.allSettled(
        recent.map((game) => api('summary', { game: game.id }))
      );
      if (requestVersion !== homeScheduleVersion) return;
      performanceList.replaceChildren(
        ...recent.map((game, index) => {
          const result = summaries[index];
          return performanceCard(
            game,
            result.status === 'fulfilled' ? topPerformance(result.value.data) : null
          );
        })
      );
      performanceStatus.hidden = recent.length > 0;
      performanceStatus.textContent = recent.length ? '' : 'No completed games found.';
    } catch {
      if (requestVersion !== homeScheduleVersion) return;
      performanceStatus.textContent = 'Recent game stats are unavailable.';
    }
  }
  function comparison(root, as, bs, duel = false) {
    if (!as.length || !bs.length) return;
    const summary = card(duel ? '1v1 comparison estimate' : '5v5 comparison estimate');
    const sides = E('div', 'api-two');
    for (const [title, ps] of [
      ['Side A', as],
      ['Side B', bs],
    ]) {
      const group = E('div');
      group.append(E('h3', '', title));
      for (const p of ps) {
        if (duel) group.append(face(p));
        group.append(playerLink(p), E('br'));
      }
      sides.append(group);
    }
    summary.append(sides);
    const sum = (ps) =>
      Object.fromEntries(
        metrics.map(([k]) => [
          k,
          ps.every((p) => Number.isFinite(p.average?.[k]))
            ? ps.reduce((n, p) => n + p.average[k], 0)
            : null,
        ])
      );
    summary.append(
      CourtStudio.compare(
        sum(as),
        sum(bs),
        duel ? playerName(as[0]) : 'А тал',
        duel ? playerName(bs[0]) : 'Б тал'
      )
    );
    note(
      summary,
      duel
        ? 'Эдгээр нь 5 × 5 тоглолтын улирлын дундаж. Жинхэнэ 1 × 1 тоглолтын ялагчийг тогтоохгүй.'
        : 'Таван тоглогчийн хувийн дунджийн нийлбэр. Хамт тоглосон бүрэлдэхүүний бодит үзүүлэлт биш.'
    );
    root.append(summary);
  }
  function renderDuel() {
    const root = title(
      'duel',
      '1v1 Player Comparison',
      'Compare real season statistics with a transparent, experimental matchup index.'
    );
    const items = poolItems();
    if (items.length < 2) {
      message(root, 'Waiting for at least two players with season data.');
      return;
    }
    if (!pool.has(state.duel[0])) state.duel[0] = items[0][0];
    if (!pool.has(state.duel[1]) || state.duel[0] === state.duel[1])
      state.duel[1] = items.find((p) => p[0] !== state.duel[0])[0];
    const c = card('Select two players');
    state.duel.forEach((id, i) =>
      c.append(
        select(i ? 'Side B' : 'Side A', items, id, (v) => {
          if (state.duel[1 - i] === v) {
            alert('Өөр өөр хоёр тоглогч сонгоно уу.');
            renderDuel();
            return;
          }
          state.duel[i] = v;
          renderDuel();
        })
      )
    );
    root.append(c);
    comparison(root, [pool.get(state.duel[0])], [pool.get(state.duel[1])], true);
  }
  function renderLineup() {
    const root = title(
      'compare',
      'Build your 5v5 matchup.',
      'Choose five distinct players per side from the selected-season player pool.'
    );
    const items = poolItems();
    const c = card('Add a player');
    state.draftTeam ||= 'all';
    c.append(
      select('Season team', [['all', 'All teams'], ...teamItems()], state.draftTeam, (v) => {
        state.draftTeam = v;
        state.draftPlayer = '';
        renderLineup();
      })
    );
    const used = state.lineups.flat(),
      available = items.filter(
        ([id]) =>
          !used.includes(id) &&
          (state.draftTeam === 'all' || pool.get(id).records.has(state.draftTeam))
      );
    if (!available.some((p) => p[0] === state.draftPlayer))
      state.draftPlayer = available[0]?.[0] || '';
    c.append(select('Player', available, state.draftPlayer, (v) => (state.draftPlayer = v)));
    for (let side = 0; side < 2; side++) {
      const b = button('Add to ' + (side ? 'B' : 'A'), () => {
        if (
          state.draftPlayer &&
          !state.lineups.flat().includes(state.draftPlayer) &&
          state.lineups[side].length < 5
        ) {
          state.lineups[side].push(state.draftPlayer);
          state.draftPlayer = '';
          renderLineup();
        }
      });
      b.disabled = !state.draftPlayer || state.lineups[side].length >= 5;
      c.append(b);
    }
    root.append(c);
    const grid = E('div', 'api-two');
    for (let i = 0; i < 2; i++) {
      const box = card(`Side ${i ? 'B' : 'A'} · ${state.lineups[i].length}/5`);
      for (const id of state.lineups[i]) {
        const row = E('div', 'api-roster-row');
        row.append(
          media.label(pool.get(id), 'player', playerName(pool.get(id))),
          button('Remove', () => {
            state.lineups[i] = state.lineups[i].filter((x) => x !== id);
            renderLineup();
          })
        );
        box.append(row);
      }
      grid.append(box);
    }
    root.append(grid);
    if (state.lineups.every((l) => l.length === 5))
      comparison(
        root,
        state.lineups[0].map((id) => pool.get(id)),
        state.lineups[1].map((id) => pool.get(id))
      );
    else message(root, 'Select five players on each side to compare.');
  }
  function renderPredict() {
    const root = title(
      'predict',
      'Player Projections',
      'A transparent baseline from actual season averages, adjusted for opponent points allowed.'
    );
    const items = poolItems();
    if (!items.length) {
      message(root, 'Player season data is loading.');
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
    if (factor === null) {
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
  function renderAll() {
    for (const fn of Object.values(renderers)) fn();
  }
  function progress() {
    window.dispatchEvent(new Event('court-data'));
    loading.textContent = `${label()} · ${completed}/${teamList.length} team feeds · ${pool.size} players${failed ? ' · ' + failed + ' unavailable' : ''}`;
  }
  async function boot() {
    const gen = ++version;
    pool = new Map();
    teamData = new Map();
    completed = 0;
    failed = 0;
    standings = null;
    leaders = null;
    injuries = null;
    seasonGames = [];
    state.lineups = [[], []];
    profileToken++;
    closeDetail();
    renderAll();
    loading.textContent = 'Loading NBA data…';
    if (!accountStore.get().user) {
      try {
        const r = await api('leaders', {}, true);
        if (gen !== version) return;
        leaders = r.data;
      } catch (e) {
        loading.textContent = e.message;
      }
      renderDashboard();
      return;
    }
    try {
      const r = await api('hierarchy');
      if (gen !== version) return;
      teamList = (r.data.conferences || [])
        .flatMap((c) => (c.divisions || []).flatMap((d) => d.teams || []))
        .filter((t) => t.alias)
        .sort((a, b) => name(a).localeCompare(name(b)));
      teamList.forEach((t) => media.register(t, 'team'));
      renderAll();
    } catch (e) {
      loading.textContent = e.message;
      return;
    }
    const jobs = [
      ['standings', (d) => (standings = d)],
      ['leaders', (d) => (leaders = d)],
      ['season-schedule', (d) => (seasonGames = d.games || [])],
    ];
    for (const [k, assign] of jobs) {
      try {
        const r = await api(k, {}, true);
        if (gen !== version) return;
        assign(r.data);
      } catch {}
      if (gen !== version) return;
      renderAll();
    }
    try {
      const r = await api('injuries');
      if (gen !== version) return;
      injuries = r.data;
    } catch {
      injuries = null;
    }
    renderDashboard();
    for (const t of teamList) {
      if (gen !== version) return;
      try {
        const r = await api('team-stats', { team: t.id }, true);
        if (gen !== version) return;
        mergeStats(r.data);
      } catch {
        failed++;
      }
      completed++;
      progress();
      if (completed === 1 || completed % 5 === 0 || completed === teamList.length) {
        const active = Object.entries(sections).find(([, r]) =>
          r.classList.contains('active')
        )?.[0];
        if (active === 'players' && !document.getElementById('api-profile')?.children.length)
          renderPlayers();
        else if (
          active &&
          active !== 'players' &&
          !(active === 'teams' && document.getElementById('api-team-detail')?.children.length)
        )
          renderers[active]();
      }
    }
    if (gen === version) {
      progress();
      for (const [id, fn] of Object.entries(renderers))
        if (id !== 'players' || !document.getElementById('api-profile')?.children.length) fn();
    }
  }
  for (const [id, root] of Object.entries(sections))
    new MutationObserver(() => {
      if (root.classList.contains('active')) renderers[id]();
    }).observe(root, { attributes: true, attributeFilter: ['class'] });
  window.CourtData = {
    snapshot: () => ({
      players: [...pool.values()],
      teams: teamList,
      teamData,
      standings: standingTeams(),
      season: label(),
      completed,
      total: teamList.length,
    }),
    showPlayer: showProfile,
    showTeam,
  };
  window.NBAPlatformModel = { combine, rating };
  loadHomeSchedule();
  boot();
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
