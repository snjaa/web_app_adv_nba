import { sheetHistory, swipeDown } from '../../js/components/MobileNavigation.js';
import { createPredictions } from './predictions.js';
import { playerDirectory } from './directory.js';
import { draftTable, clubLabel } from './draft-table.js';
import { createDraft } from './draft.js';
import { LoadingIndicator, loader, beginLoading } from '../../js/components/LoadingIndicator.js';
import { mountLineup } from './lineup.js';
import { Comparison } from '../../js/components/Comparison.js';
import { createRoot, h } from '../../js/core/runtime.js';
import { teamValues, playerValues, recentMeetings } from './comparison-model.js';
import { formatTipOff, tomorrowGames, tomorrowStart } from '../../js/core/game-time.js';
import { tiltCard } from '../../js/core/cardTilt.js';
import { searchKey } from './lineup-model.js';
import { createPerformances, gameStats } from './performance-cards.js';
import { playerDetail } from './player-detail.js';
import { teamDetail } from './team-detail.js';
import { identity, icon } from './detail-ui.js';
import { teamLogoUrl, teams as brands, matchupColors } from '../../js/core/theme.js';
import { featuredPlayers } from '../../js/core/featuredPlayers.js';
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
  for (const id of [
    'dashboard',
    'players',
    'draft',
    'teams',
    'compare',
    'duel',
    'predict',
    'standings',
  ]) {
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
  function seasonControls() {
    const controls = E('div', 'directory-season');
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
    stageSelect.value = stage;
    yearSelect.onchange = stageSelect.onchange = () => {
      year = yearSelect.value;
      stage = stageSelect.value;
      boot();
    };
    controls.append(yearSelect, stageSelect);
    return controls;
  }
  const footer = document.querySelector('.footer');
  footer.replaceChildren(
    E('span', '', '© COURTSIDE IQ · Not affiliated with the NBA'),
    E('span', '', 'Source: Sportradar NBA · Predictions and movement are estimates')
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
    text.append(E('span', 'rp-kicker', 'SPORTRADAR NBA · ' + label()), E('h2', 'pagetitle', h));
    if (sub !== undefined) text.append(E('p', 'pagelead', sub));
    top.append(text);
    if (id !== 'dashboard') top.append(seasonControls());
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
  function mergeStats(data) {
    teamData.set(data.id, data);
    media.register(data, 'team');
    for (const p of data.players || []) {
      let old = pool.get(p.id);
      if (!old) old = { ...p, records: new Map() };
      old.records.set(data.id, {
        total: p.total,
        average: p.average,
        jersey: p.jersey_number,
        position: p.primary_position || p.position,
      });
      Object.assign(old, combine([...old.records.values()]));
      pool.set(p.id, old);
      media.register(old);
    }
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
      wrap.append(img);
    }
    return wrap;
  }
  // Leave the initials visible while lazy-loaded photos are pending.
  function showWhenReady(img) {
    if (!img) return;
    const ready = () => img.classList.add('card-loaded');
    if (img.complete && img.naturalWidth) ready();
    else img.addEventListener('load', ready, { once: true });
  }
  function cardColors(node, alias) {
    const brand = brands.get(alias);
    if (!brand) return;
    node.style.setProperty('--club-a', brand.primary);
    node.style.setProperty('--club-b', brand.secondary);
    node.style.setProperty('--club-mark', 'url("' + brand.logo + '")');
  }
  function playerCard(p) {
    const clubs = [...(p.records?.keys() || [])]
      .map((id) => team(id))
      .filter(Boolean)
      .map((t) => teamLabel(t, t.alias));
    const card = CourtUI.element(CourtUI.PlayerCard, {
      player: p,
      name: playerName(p),
      face: face(p),
      clubs,
      teamNames: badges(p),
      format: N,
      onOpen: showProfile,
    });
    const wrap = E('div', 'fy-directory');
    showWhenReady(card.querySelector('.api-face img'));
    cardColors(wrap, team(p.team)?.alias);
    wrap.append(card);
    if (window.CourtPersonal) wrap.append(CourtPersonal.followButton(p, 'players'));
    return wrap;
  }
  const detailDialog = E('dialog', 'api-detail-dialog');
  detailDialog.setAttribute('aria-labelledby', 'api-detail-title');
  document.body.append(detailDialog);
  let detailOrigin = null,
    closeTimer,
    finishDetail,
    parentTeam,
    detailRequest;
  const details = sheetHistory(() => returnToTeam(true));
  function returnToTeam(fromHistory = false) {
    if (!parentTeam) return closeDetail(fromHistory);
    if (fromHistory !== true) details.leave(false);
    profileToken++;
    finishDetail?.();
    detailRequest?.abort();
    const { children, scroll, focus, request, offsets } = parentTeam;
    parentTeam = null;
    detailRequest = request;
    detailDialog.replaceChildren(...children);
    // The tab observer reattaches its indicator after this DOM is reinserted.
    // Restore scroll bounds once its mobile layout is active.
    const restore = () => {
      if (request.signal.aborted || request !== detailRequest) return;
      detailDialog.scrollTop = scroll;
      for (const [node, left, top] of offsets) node.scrollTo(left, top);
    };
    focus?.focus({ preventScroll: true });
    restore();
    requestAnimationFrame(restore);
  }
  function closeDetail(fromHistory = false) {
    if (!detailDialog.open || detailDialog.classList.contains('is-closing')) return;
    if (fromHistory !== true) details.leave();
    detailRequest?.abort();
    parentTeam?.request.abort();
    parentTeam = null;
    finishDetail?.();
    profileToken++;
    detailDialog.classList.add('is-closing');
    clearTimeout(closeTimer);
    closeTimer = setTimeout(
      () => {
        detailDialog.close();
        detailDialog.replaceChildren();
        detailDialog.classList.remove('is-closing');
        document.body.classList.remove('api-detail-open');
        if (detailOrigin?.isConnected) detailOrigin.focus({ preventScroll: true });
      },
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180
    );
  }
  detailDialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.target.closest('dialog') !== detailDialog) return;
    event.preventDefault();
    if (!event.repeat) returnToTeam();
  });
  detailDialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    returnToTeam();
  });
  detailDialog.addEventListener('click', (e) => {
    if (e.target === detailDialog) {
      const r = detailDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        closeDetail();
    }
  });
  function openDetail(title, id, mode, source) {
    if (source) {
      const offsets = Array.from(detailDialog.querySelectorAll('.dv-scroll,.dv-tabs'), (node) => [
        node,
        node.scrollLeft,
        node.scrollTop,
      ]);
      parentTeam = {
        offsets,
        children: [...detailDialog.children],
        scroll: detailDialog.scrollTop,
        focus: source,
        request: detailRequest,
      };
    } else {
      detailRequest?.abort();
      parentTeam?.request.abort();
      parentTeam = null;
    }
    detailRequest = new AbortController();
    finishDetail?.();
    clearTimeout(closeTimer);
    detailDialog.classList.remove('is-closing');
    detailDialog.classList.toggle('dv', !!mode);
    if (!detailDialog.open || source) details.push();
    if (!detailDialog.open) detailOrigin = document.activeElement;
    const head = E('header', 'api-detail-header'),
      heading = E('h2', '', title);
    heading.id = 'api-detail-title';
    const close = button('', closeDetail, 'api-detail-close');
    close.append(icon('close'));
    close.setAttribute('aria-label', 'Close details');
    close.autofocus = true;
    if (mode) {
      const back = button(
        source ? 'Back to team' : mode === 'player' ? 'Players' : 'Teams',
        returnToTeam,
        'dv-back'
      );
      back.prepend(icon('down'));
      head.append(back);
      head.append(E('span', 'dv-divider', '/'));
    }
    head.append(heading);
    if (mode) head.append(E('small', 'dv-caption', label()));
    head.append(close);
    swipeDown(head, () => returnToTeam());
    const area = E('div', 'api-detail-body');
    area.id = id;
    detailDialog.replaceChildren(head, area);
    if (!detailDialog.open) detailDialog.showModal();
    document.body.classList.add('api-detail-open');
    detailDialog.scrollTop = 0;
    close.focus({ preventScroll: true });
    return area;
  }
  function loadingDetail(area, alias, title) {
    identity(area, alias);
    const skeleton = E('div', 'dv-skeleton');
    area.append(skeleton);
    return (finishDetail = beginLoading(skeleton, title, { size: 'large' }));
  }
  function retryDetail(area, message, retry) {
    const notice = E('div', 'dv-notice', message);
    notice.append(button('Retry', retry, 'dv-button'));
    area.append(notice);
  }
  let updatePlayers;
  const visiblePlayers = new Map();
  function renderPlayers() {
    if (!ready || !accountStore.get().user) return;
    if (!updatePlayers) {
      const root = title('players', 'Player Explorer', '');
      root.querySelector('.pagelead').remove();
      updatePlayers = playerDirectory({
        root,
        filters: state,
        season: year,
        stage,
        setClubs(clubs) {
          if (!teamList.length) {
            teamList = clubs;
            teamList.forEach((t) => media.register(t, 'team'));
          }
        },
        playerCard(p) {
          const player = {
            ...p,
            records: new Map([[p.team, { average: p.average, total: p.total }]]),
          };
          visiblePlayers.set(p.id, player);
          return tiltCard(playerCard(player));
        },
        clearPage: () => visiblePlayers.clear(),
      });
    }
    updatePlayers.show();
  }
  async function showProfile(id, game, from) {
    if (!accountStore.get().user) return navigate('login');
    const known =
      from?.player ||
      visiblePlayers.get(id) ||
      pool.get(id) ||
      favoritePlayers.get(id) ||
      leaderStats.get(id)?.player ||
      media.resolve(id);
    const title = playerName(known);
    const area = openDetail(
      title === 'Player' ? 'Player profile' : title,
      'api-profile',
      'player',
      from?.source
    );
    const clubId =
      from?.team.id ||
      known?.team?.id ||
      (typeof known?.team === 'string' ? known.team : known?.records?.keys().next().value);
    const hint = from?.team || team(clubId);
    async function load() {
      const token = ++profileToken;
      area.replaceChildren();
      const finish = loadingDetail(area, hint?.alias, 'Loading player profile…');
      try {
        const [profile] = await Promise.all([
          api('profile', { player: id }).catch(() => null),
          injuriesFeed(),
        ]);
        if (token !== profileToken || !area.isConnected) return;
        const p = { ...known, ...profile?.data };
        let current = p.team?.id ? { ...team(p.team.id), ...p.team } : hint;
        if (!profile?.data) {
          if (clubId && !teamData.has(clubId)) await teamFeed(clubId);
          if (token !== profileToken || !area.isConnected) return;
          const entries = from
            ? [[clubId, from.player]]
            : [...(pool.get(id)?.records || known?.records || [])];
          const stints = entries
            .map(([key, line]) => ({ ...team(key), ...line, id: key }))
            .filter((r) => r.total || r.average);
          if (stints.length) p.seasons = [{ type: stage, year, teams: stints }];
          current ??= team(stints[0]?.id);
        }
        area.replaceChildren();
        if (!profile?.data)
          retryDetail(area, 'Full profile unavailable. Showing available season data.', load);
        if (!p.id) {
          if (game?.player) area.append(gameStats(game));
          return;
        }
        media.register(p);
        document.getElementById('api-detail-title').textContent = playerName(p);
        playerDetail(area, {
          p,
          team: current || p.seasons?.[0]?.teams?.at(-1) || {},
          year,
          stage,
          injuries,
          game,
        });
      } catch (error) {
        if (token === profileToken && area.isConnected) {
          area.replaceChildren();
          retryDetail(area, error.message, load);
        }
      } finally {
        finish();
      }
    }
    return load();
  }
  function standingTeams() {
    return (standings?.conferences || []).flatMap((c) =>
      (c.divisions || []).flatMap((d) =>
        (d.teams || []).map((t) => ({ ...t, conference: c.name, division: d.name }))
      )
    );
  }
  function renderStandings() {
    const root = title('standings', 'League Standings');
    if (!standings?.conferences?.length) {
      if (waiting('standings')) root.append(loader('Loading standings…'));
      else message(root, 'Standings unavailable for this season.');
      return;
    }
    const grid = E('div', 'standings-grid');
    const west = (c) => /^west/i.test(c.name || c.alias);
    const conferences = [...standings.conferences].sort(
      (a, b) => Number(west(b)) - Number(west(a))
    );
    const season = standings.season;
    const modernFormat =
      stage === 'REG' &&
      +year >= 2020 &&
      (!season?.type || season.type === stage) &&
      (!season?.year || +season.year === +year);
    let showLegend = false;
    for (const c of conferences) {
      const section = E('section', 'conference-section');
      const title = (c.name || c.alias).toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
      const { area, body } = draftTable(title, ['Rank', 'Team', 'W', 'L', 'Pct', 'Streak']);
      const rows = (c.divisions || [])
        .flatMap((d) => d.teams || [])
        .sort(
          (a, b) =>
            (a.rank?.conference ?? 99) - (b.rank?.conference ?? 99) ||
            (b.win_pct || 0) - (a.win_pct || 0)
        );
      const ranked = modernFormat && rows.some((t) => t.wins > 0 || t.losses > 0);
      for (const t of rows) {
        const row = body.insertRow(),
          cell = row.insertCell(),
          rank = t.rank?.conference;
        cell.className = 'draft-pick';
        cell.append(E('b', '', rank ? String(rank).padStart(2, '0') : '—'));
        if (ranked && rank >= 1 && rank <= 15) {
          showLegend = true;
          row.className = rank <= 6 ? 'playoffs' : rank <= 10 ? 'play-in' : 'outside';
          if (rank === 6 || rank === 10) row.classList.add('cutoff');
        }
        const alias =
          t.alias ||
          team(t.id)?.alias ||
          [...brands.values()].find((b) => b.club === t.name)?.alias;
        row.insertCell().append(clubLabel({ ...t, alias }, name(t), () => showTeam(t.id)));
        for (const value of [t.wins, t.losses, pct(t.win_pct)])
          row.insertCell().textContent = value ?? '—';
        const streak = row.insertCell(),
          { kind, length } = t.streak || {};
        if (length > 0 && ['win', 'loss'].includes(kind)) {
          const badge = E('span', 'standing-streak ' + kind, (kind === 'win' ? 'W' : 'L') + length);
          badge.title =
            length +
            ' consecutive ' +
            (kind === 'win' ? 'win' : 'loss') +
            (length > 1 ? (kind === 'win' ? 's' : 'es') : '');
          streak.append(badge);
        } else streak.textContent = '—';
      }
      section.append(E('h2', '', title), area);
      grid.append(section);
    }
    root.append(grid);
    if (showLegend) {
      const legend = E('div', 'standings-key');
      legend.append(
        E('span', 'playoffs', 'Playoffs'),
        E('span', 'play-in', 'Play-In'),
        E('span', 'outside', 'Outside Play-In')
      );
      root.append(legend);
    }
  }
  const comparisonHost = E('div', 'team-comparison');
  const comparisonRoot = createRoot(comparisonHost);
  let seasonGames = [],
    hierarchyFailed = false;
  const missingTeams = new Set();
  function drawTeamComparison() {
    if (teamList.length < 2) {
      comparisonRoot.render(
        hierarchyFailed
          ? h(
              'p',
              { className: 'api-message', role: 'status' },
              'Team directory unavailable. Please try again later.'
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
        ids: [id],
        reference: t.reference,
        values: teamValues(teamData.get(id), record),
      };
    });
    matchupColors(sides);
    const pending = sides.filter((s) => !teamData.has(s.id) && !missingTeams.has(s.id));
    const missing = sides.filter((s) => missingTeams.has(s.id));
    const status = [];

    if (missing.length)
      status.push(
        missing.map((s) => s.alias).join(' and ') +
          ' statistics unavailable. Please try again later.'
      );
    comparisonRoot.render(
      h(Comparison, {
        kind: 'team',
        sides,
        options: teamList.map((t) => ({ id: t.id, name: name(t) })),
        status: status.join(' '),
        loading: pending.length
          ? 'Loading ' + pending.map((s) => s.alias).join(' and ') + ' statistics…'
          : '',
        season: label(),
        games: seasonGames,
        archive: usesArchive,
        league: teamList.map((t) =>
          teamValues(
            teamData.get(t.id),
            records.find((r) => r.id === t.id)
          )
        ),
        meetings: recentMeetings(
          seasonGames.map((g) => ({
            ...g,
            home_points: g.home_points ?? g.home?.points,
            away_points: g.away_points ?? g.away?.points,
          })),
          state.teamA,
          state.teamB
        ),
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
      const jump = button(
        'Compare teams',
        () => {
          comparisonHost.scrollIntoView({ block: 'start' });
          comparisonHost.tabIndex = -1;
          comparisonHost.focus({ preventScroll: true });
        },
        'mobile-compare'
      );
      jump.append(icon('down'));
      root.querySelector('.sectionhead').append(jump);
      root.prepend(comparisonHost);
    }
    drawTeamComparison();
    root.querySelector('.api-team-grid')?.remove();
    const grid = E('div', 'api-team-grid'),
      rows = standingTeams();
    for (const t of teamList) {
      const box = card(name(t));
      const badge = media.avatar(t, 'team', true);
      showWhenReady(badge.querySelector('img'));
      box.prepend(badge);
      const r = rows.find((s) => s.id === t.id),
        d = teamData.get(t.id);
      note(box, `${t.alias} · ${r ? `${r.wins} wins · ${r.losses} losses` : 'No record'}`);
      note(
        box,
        `Points scored: ${N(d?.own_record?.average?.points)} · Points allowed: ${N(d?.opponents?.average?.points)} points per game`
      );
      box.classList.add('api-team-select');
      box.dataset.teamCard = t.alias;
      cardColors(box, t.alias);
      const summary = E('div', 'mobile-record');
      const rank = r?.rank?.conference;
      summary.append(
        E(
          'b',
          '',
          [
            t.alias,
            r && r.wins != null && r.losses != null ? r.wins + '–' + r.losses : 'No record',
            rank ? '#' + rank + ' ' + (r.conference || '').split(' ')[0].replace(/ern$/i, '') : '',
          ]
            .filter(Boolean)
            .join(' · ')
        ),
        E('span', '', N(d?.own_record?.average?.points) + ' PPG'),
        E('span', '', N(d?.opponents?.average?.points) + ' OPP')
      );
      box.append(summary);
      box.tabIndex = 0;
      box.setAttribute('role', 'button');
      box.setAttribute('aria-label', 'View ' + name(t));
      box.onclick = () => showTeam(t.id);
      box.onkeydown = (e) => {
        if (e.target !== box) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          showTeam(t.id);
        }
      };
      box.append(E('span', 'api-link', 'View team →'));
      if (window.CourtPersonal) box.append(CourtPersonal.followButton(t, 'teams'));
      grid.append(tiltCard(box, brands.get(t.alias)?.primary));
    }
    root.append(grid);
  }
  let scheduleFailed = false;
  function meetingsFeed() {
    return once(
      'meetings',
      () => api('season-schedule', {}, true),
      (data) => {
        seasonGames = data?.games || [];
      }
    );
  }
  async function showTeam(id) {
    if (!accountStore.get().user) return navigate('login');
    const known = team(id) || standingTeams().find((t) => t.id === id);
    const area = openDetail(name(known), 'api-team-detail', 'team');
    const { signal } = detailRequest;
    async function load() {
      const token = ++profileToken;
      area.replaceChildren();
      const finish = loadingDetail(area, known?.alias, 'Loading team profile…');
      try {
        const [result] = await Promise.all([
          api('roster', { team: id }).catch(() => null),
          teamFeed(id),
          standingsFeed(),
          meetingsFeed(),
          injuriesFeed(),
        ]);
        if (token !== profileToken || !area.isConnected) return;
        const profile = result?.data,
          stats = teamData.get(id),
          records = standingTeams(),
          record = records.find((r) => r.id === id);
        const current = { ...record, ...stats, ...known, ...profile, id };
        area.replaceChildren();
        if (!stats || (!profile && !usesArchive))
          retryDetail(
            area,
            !stats ? 'Team statistics unavailable.' : 'Current roster unavailable.',
            () => {
              if (missingTeams.delete(id)) {
                failed--;
                completed--;
                jobs.delete('team:' + id);
              }
              load();
            }
          );
        media.register(current, 'team');
        document.getElementById('api-detail-title').textContent = name(current);
        teamDetail(area, {
          team: current,
          profile,
          stats,
          record,
          standings: records,
          teamData,
          year,
          stage,
          injuries: injuries?.teams?.find((t) => t.id === id)?.players,
          schedule: seasonGames,
          archive: usesArchive,
          signal,
          close: closeDetail,
          openPlayer: (player, source) =>
            showProfile(player.id, null, { player, source, team: current }),
        });
      } catch (error) {
        if (token === profileToken && area.isConnected) {
          area.replaceChildren();
          retryDetail(area, error.message, load);
        }
      } finally {
        finish();
      }
    }
    return load();
  }
  let recentGames = [],
    recentStatus = null;
  let recentExpires = 0;
  const performances = createPerformances((game) => {
    if (!accountStore.get().user) return navigate('login');
    const key = searchKey(game.player.name);
    const matches = (p) => searchKey(playerName(p)) === key;
    const match =
      [...pool.values()].find(matches) ||
      leaders?.categories?.flatMap((c) => c.ranks || []).find((r) => matches(r.player))?.player ||
      homePortraits.find((p) => searchKey(p.name) === key);
    if (match) return showProfile(match.id, game);
    // ESPN IDs are not Sportradar profile IDs. Retain the original external profile fallback.
    const area = openDetail(game.player.name, 'api-profile');
    area.append(gameStats(game));
    if (game.player.id) {
      const link = E('a', 'api-link', 'View ESPN profile →');
      link.href = 'https://www.espn.com/nba/player/_/id/' + encodeURIComponent(game.player.id);
      area.append(link);
    }
  });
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
      recentStatus = 'Recent game results are unavailable. Please try again later.';
    }
    performances.update(recentGames, recentStatus);
  }
  function ensurePerformances() {
    if (recentExpires > Date.now() || jobs.has('recent-performances')) return;
    const currentJobs = jobs;
    currentJobs.set(
      'recent-performances',
      loadPerformances().finally(() => currentJobs.delete('recent-performances'))
    );
  }
  function leaderboard() {
    const panel = card('League top 10');
    panel.classList.add('home-leaders');
    const controls = seasonControls();
    const category = E('select', 'formcontrol');
    category.setAttribute('aria-label', 'Per-game category');
    for (const [key, title] of [
      ['points', 'Points'],
      ['rebounds', 'Rebounds'],
      ['assists', 'Assists'],
      ['steals', 'Steals'],
      ['blocks', 'Blocks'],
      ['three_points_made', '3-pointers made'],
    ])
      category.append(new Option(title, key));
    category.value = state.leader;
    controls.append(category);
    const results = E('div');
    results.setAttribute('aria-live', 'polite');
    panel.append(controls, results);

    function update() {
      const categoryData = leaders?.categories?.find(
        (c) => c.name === state.leader && c.type === 'average'
      );
      results.replaceChildren();
      panel.setAttribute('aria-busy', String(waiting('leaders')));
      if (categoryData?.ranks?.length) {
        const rows = categoryData.ranks.slice(0, 10).map(({ rank, player, score }) => {
          const badge = E('span', 'home-rank', rank ?? '—');
          badge.dataset.rank = rank ?? '';
          return [badge, dashboardPlayer(player), N(score)];
        });
        results.append(table(['Rank', 'Player', 'Average'], rows));
      } else if (waiting('leaders')) results.append(loader('Loading league leaders…'));
      else note(results, 'No qualified leaders returned for this season/category.');
    }
    category.onchange = () => {
      state.leader = category.value;
      update();
    };
    update();
    return panel;
  }

  const homePortraits = Object.values(featuredPlayers);
  function dashboardPlayer(player) {
    const link = playerLink(player);
    const local = homePortraits.find(
      (p) => p.id === player.id || p.reference === String(player.reference)
    );
    const avatar = link.querySelector('.nba-avatar');
    const image = avatar.querySelector('img') || (local && E('img'));
    if (!image) return link;
    image.onload = () => avatar.classList.add('has-photo');
    if (local) {
      const fallback = image.src;
      image.alt = '';
      image.loading = 'lazy';
      image.onerror = () => {
        image.onerror = () => image.remove();
        if (fallback) image.src = fallback;
        else image.remove();
      };
      image.src = local.heroImage;
      if (!image.parentNode) avatar.append(image);
    }
    return link;
  }

  function dashboardTeam(t) {
    const label = teamLabel(t, t.alias || t.name);
    // The schedule fallback supplies ESPN abbreviations without NBA reference IDs.
    if (t.alias) label.classList.add('home-club');
    if (!label.querySelector('img') && /^[A-Z]{2,4}$/.test(t.alias)) {
      const logo = E('img');
      logo.alt = '';
      logo.loading = 'lazy';
      logo.onerror = () => logo.remove();
      logo.src = teamLogoUrl(t.alias);
      label.querySelector('.nba-avatar').append(logo);
    }
    return label;
  }

  function statusBadge(status) {
    const badge = E('span', 'home-status', status || '—');
    badge.dataset.status = (status || '').trim().toLowerCase().replace(/[ _]+/g, '-');
    return badge;
  }

  function renderDashboard() {
    const root = sections.dashboard;
    if (!root.querySelector('.editorial-hero')) {
      title(
        'dashboard',
        'Know the game. Follow the numbers.',
        'Current schedules and injuries are shown separately.'
      );
      root.append(CourtStudio.hero(), CourtStudio.journey(), performances.section);
      performances.update(recentGames, recentStatus);
    } else {
      root.querySelector('.sectionhead .rp-kicker').textContent = 'SPORTRADAR NBA · ' + label();
      root
        .querySelectorAll(':scope > .api-two, :scope > .api-card')
        .forEach((node) => node.remove());
    }
    const grid = E('div', 'api-two');
    grid.append(leaderboard());
    const sched = card('Upcoming games');
    sched.id = 'api-upcoming';
    grid.append(sched);
    root.append(grid);
    renderUpcoming();
    const injuryBox = card('Latest injury report');
    injuryBox.classList.add('home-injuries');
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
            dashboardPlayer(p),
            dashboardTeam(t),
            statusBadge(i.status),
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
    // The hero still needs the next matchup even if the team is idle tomorrow.
    const games = tomorrowGames(upcoming);
    box.replaceChildren(E('h3', '', 'Upcoming games · Tomorrow'));
    if (games.length)
      box.append(
        table(
          ['Tip-off · your local time', 'Away', 'Home', 'Status'],
          games.map((g) => [
            formatTipOff(g.scheduled),
            dashboardTeam(g.away),
            dashboardTeam(g.home),
            statusBadge(g.status),
          ])
        )
      );
    const loading = scheduleError === null && !games.length;
    box.setAttribute('aria-busy', String(loading));
    if (loading) box.append(loader('Loading upcoming games…'));
    else if (scheduleError) note(box, scheduleError);
    else if (!games.length) note(box, 'No games are scheduled for tomorrow.');
  }
  let nextMidnight = 0;
  let scheduleTimer;
  function ensureUpcoming() {
    const now = new Date();
    const midnight = tomorrowStart(now).getTime();
    if (nextMidnight !== midnight || !jobs.has('upcoming')) {
      nextMidnight = midnight;
      scheduleError = null;
      renderUpcoming();
      jobs.set('upcoming', loadUpcoming());
    }
    clearTimeout(scheduleTimer);
    scheduleTimer = setTimeout(
      () => {
        if (!document.hidden && activeView() === 'dashboard') ensureUpcoming();
      },
      midnight - now.getTime() + 100
    );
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
        if (data.partial) notice = 'Some schedule data is temporarily unavailable.';
      } catch (error) {
        if (usesArchive) throw error;
        const season = now.getUTCFullYear() - Number(now.getUTCMonth() < 8);
        const { data } = await api('season-schedule', { season: String(season), stage: 'REG' });
        games = withinThreeDays(data.games || []);
      }
      if (generation !== version) return;
      scheduleError = notice;
      upcoming = games;
    } catch (e) {
      if (generation !== version) return;
      upcoming = [];
      scheduleError = e.message;
    }
    renderUpcoming();
    window.dispatchEvent(new Event('court-schedule'));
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
              'Two players with season data are required. Try another season.'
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
      // The season identity for a traded player is the club with the most appearances.
      const ids = [...player.records.keys()].sort(
        (a, b) =>
          (player.records.get(b).total?.games_played || 0) -
            (player.records.get(a).total?.games_played || 0) || a.localeCompare(b)
      );
      const stints = ids.map((teamId) => {
        const t = team(teamId),
          r = player.records.get(teamId);
        const color =
          brands.get(t?.alias)?.primary ||
          t?.team_colors?.find((c) => c.type === 'primary')?.hex_color;
        return {
          teamId,
          teamAlias: t?.alias,
          club: t ? name(t) : badges(player),
          reference: t?.reference,
          color: /^#[a-f0-9]{6}$/i.test(color) ? color : index ? 'var(--blue)' : 'var(--red)',
          record: [
            r.jersey != null && '#' + r.jersey,
            r.position || player.primary_position || player.position,
            Number.isFinite(player.total.games_played) && player.total.games_played + ' GP',
          ]
            .filter(Boolean)
            .join(' · '),
        };
      });
      const fullName = playerName(player);
      return {
        id,
        ids,
        stints,
        ...stints[0],
        name: fullName,
        alias: player.last_name || fullName.split(' ').at(-1),
        portrait: player.reference,
        values: playerValues(player, teamData),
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
        games: seasonGames,
        archive: usesArchive,
        league: [...pool.values()]
          .filter((p) => p.total.games_played > 0)
          .map((p) => playerValues(p, teamData)),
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
    if (!pool.size) return message(root, 'Player data unavailable. Please try again later.');
    unmountLineup = mountLineup(root, state, pool, teamItems(), playerName);
  }
  function closeLineup() {
    unmountLineup?.();
    unmountLineup = null;
  }
  let predictions;
  function renderPredict() {
    predictions ??= createPredictions(sections.predict, seasonControls);
    predictions({
      schedule: () => api('season-schedule', {}, true),
      label: label(),
      archive: usesArchive,
      pending: directoryPending() || waiting('standings'),
      failed,
      pool,
      items: poolItems(),
      badges,
      teams: teamList,
      feeds: teamData,
      standings: standingTeams(),
    });
  }
  const draftView = createDraft(
    sections.draft,
    showProfile,
    (id) => api('roster', { team: id }),
    openDetail
  );
  const renderers = {
    draft: () => draftView(true, teamList, ready && !usesArchive),
    dashboard: renderDashboard,
    players: renderPlayers,
    teams: renderTeams,
    standings: renderStandings,
    compare: renderLineup,
    duel: renderDuel,
    predict: renderPredict,
  };
  const directoryViews = new Set(['teams', 'duel', 'compare', 'predict']);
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
  function syncProgress() {
    const id = activeView();
    if (id && id !== 'dashboard' && id !== 'players') {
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
    const show = !!partial && !sections[id]?.querySelector('.dribble:not(.dribble-slot .dribble)');
    if (show) sections[id].querySelector('.sectionhead')?.append(progress);
    else progress.remove();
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
      renderers[id]();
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
          if (key === 'meetings') scheduleFailed = true;
          if (key === 'hierarchy') hierarchyFailed = true;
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
      document.querySelector('#account.active .fy-manager') ||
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
    // Show the reference matchup early without issuing any extra requests.
    const directory =
      activeView() === 'predict'
        ? [...teamList].sort((a, b) => Number(b.alias === 'LAL') - Number(a.alias === 'LAL'))
        : teamList;
    for (const t of directory) {
      if (generation !== version || !needsDirectory()) return;
      if (teamData.has(t.id) || missingTeams.has(t.id)) continue;
      await (jobs.get('team:' + t.id) || teamFeed(t.id));
      if (generation !== version) return;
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
      ensureUpcoming();
      if (signed) tasks.push(injuriesFeed());
      if (signed) {
        const favorites = window.CourtPersonal?.favorites();
        if (favorites?.teams.length || favorites?.players.length)
          tasks.push(
            hierarchy(),
            standingsFeed(),
            meetingsFeed(),
            ...favorites.teams.map((t) => teamFeed(t.id))
          );
        for (const saved of favorites?.players || []) {
          if (usesArchive) continue;
          tasks.push(seasonProfile(saved.id));
        }
      }
    }
    if (signed && id === 'draft') tasks.push(hierarchy());
    if (signed && ['teams', 'standings', 'predict'].includes(id)) tasks.push(standingsFeed());
    if (signed && ['teams', 'duel'].includes(id)) {
      tasks.push(meetingsFeed());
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
  function boot() {
    settled.clear();
    leaderStats.clear();
    seasonGames = [];
    scheduleFailed = false;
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
    // Completed games are independent of the statistics season.
    standings = leaders = injuries = null;
    closeLineup();
    sections.compare.replaceChildren();
    state.lineups = null;
    profileToken++;
    closeDetail();
    ready = true;
    if (document.querySelector('#account.active')) window.CourtData.followingDirectory();
    updatePlayers?.cancel();
    visiblePlayers.clear();
    updatePlayers = null;
    state.team = 'all';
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
        if (id === 'players') updatePlayers?.cancel();
        if (id === 'compare') closeLineup();
        if (id === 'draft') draftView(false, teamList, false);
        if (detailDialog.open) closeDetail();
      }
      syncProgress();
    }).observe(root, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ready && activeView() === 'dashboard') {
      ensurePerformances();
      ensureUpcoming();
    }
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
    refreshFavorites: () => activeView() === 'dashboard' && loadView('dashboard'),
    async followingDirectory() {
      if (!ready || !accountStore.get().user) return;
      ensureDirectory();
      await standingsFeed();
      window.dispatchEvent(new Event('court-data'));
    },
    async opponent(id) {
      if (!ready || !id || jobs.has('team:' + id)) return;
      await teamFeed(id);
      window.dispatchEvent(new Event('court-data'));
    },
    async scoreboard() {
      const generation = version;
      await meetingsFeed();
      if (generation === version) window.dispatchEvent(new Event('court-data'));
    },
    followingFeed: api,
    retryFollowing() {
      if (scheduleFailed) {
        jobs.delete('meetings');
        settled.delete('meetings');
        scheduleFailed = false;
      }
      if (hierarchyFailed) {
        jobs.delete('hierarchy');
        hierarchyFailed = false;
      }
      for (const id of missingTeams) {
        jobs.delete('team:' + id);
        settled.delete('team:' + id);
        completed--;
        failed--;
      }
      missingTeams.clear();
      if (!standings) jobs.delete('standings');
      for (const p of window.CourtPersonal.favorites().players)
        if (!favoritePlayers.has(p.id)) {
          const key = 'profile:' + year + ':' + stage + ':' + p.id;
          jobs.delete(key);
          settled.delete(key);
        }
      if (activeView() === 'dashboard') loadView('dashboard');
      else window.CourtData.followingDirectory();
    },
    snapshot: () => ({
      year,
      stage,
      version,
      directoryPending: directoryPending(),
      favoritesPending: favoritesPending(),
      ready,
      usesArchive,
      scheduleFailed,
      hierarchyFailed,
      failed,
      profileFailed:
        !usesArchive &&
        window.CourtPersonal?.favorites()?.players.some(
          (p) =>
            settled.has('profile:' + year + ':' + stage + ':' + p.id) &&
            !favoritePlayers.has(p.id) &&
            !pool.has(p.id)
        ),
      games: seasonGames,
      schedulePending: waiting('meetings'),
      injuries: injuries?.teams?.flatMap((t) => t.players || []) || [],
      profiles: favoritePlayers,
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
      }
    } catch {}
    boot();
  })();
  navigate(
    [
      'arena',
      'dashboard',
      'players',
      'draft',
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
