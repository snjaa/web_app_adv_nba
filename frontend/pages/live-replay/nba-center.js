import { beginLoading } from '../../js/components/LoadingIndicator.js';
import { formatTipOff } from '../../js/core/game-time.js';
import { NBAIdentity } from '../../shell/nba-identity.js';
import { CourtStudio } from '../../shell/studio.js';
import { ReplayMotion } from './replay-motion.js';
import { ReplayModes } from './replay-modes.js';
(() => {
  'use strict';
  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const media = NBAIdentity;
  const easternDate = () =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  const courtSVG =
    '<svg viewBox="0 0 1128 600" aria-hidden="true"><rect width="1128" height="600" fill="#c58a55"/><g stroke="#fce5c9" stroke-width="3" fill="none"><rect x="2" y="2" width="1124" height="596"/><path d="M564 0V600M0 204H228V396H0M1128 204H900V396H1128M0 36H170A285 285 0 0 1 170 564H0M1128 36H958A285 285 0 0 0 958 564H1128M48 264V336M1080 264V336"/><circle cx="564" cy="300" r="72"/><circle cx="228" cy="300" r="72"/><circle cx="900" cy="300" r="72"/><circle cx="63" cy="300" r="9"/><circle cx="1065" cy="300" r="9"/></g></svg>';
  function normalize(data) {
    const seen = new Map();
    for (const p of data.periods || [])
      for (const e of p.events || [])
        seen.set(e.id, {
          ...e,
          periodLabel: p.type === 'overtime' ? 'OT ' + p.number : 'Q' + p.number,
          periodSequence: p.sequence ?? p.number,
        });
    return [...seen.values()].sort(
      (a, b) => a.periodSequence - b.periodSequence || (a.sequence || 0) - (b.sequence || 0)
    );
  }
  function playerStats(events, id) {
    const s = { PTS: 0, REB: 0, AST: 0, STL: 0, BLK: 0, PF: 0, TO: 0, FG: '', '3PT': '', FT: '' };
    let fg = 0,
      fga = 0,
      th = 0,
      tha = 0,
      ft = 0,
      fta = 0;
    for (const e of events)
      for (const v of e.statistics || []) {
        if (v.player?.id !== id) continue;
        if (v.type === 'fieldgoal') {
          fga++;
          if (v.three_point_shot) tha++;
          if (v.made) {
            fg++;
            if (v.three_point_shot) th++;
            s.PTS += v.points ?? (v.three_point_shot ? 3 : 2);
          }
        } else if (v.type === 'freethrow') {
          fta++;
          if (v.made) {
            ft++;
            s.PTS += v.points ?? 1;
          }
        } else {
          const key = {
            rebound: 'REB',
            assist: 'AST',
            steal: 'STL',
            block: 'BLK',
            personalfoul: 'PF',
            offensivefoul: 'PF',
            turnover: 'TO',
          }[v.type];
          if (key) s[key]++;
        }
      }
    s.FG = `${fg}/${fga}`;
    s['3PT'] = `${th}/${tha}`;
    s.FT = `${ft}/${fta}`;
    return s;
  }
  function courtLineup(events, index) {
    const players = [],
      used = new Set();
    let carried = false,
      missing = false;
    for (const side of ['home', 'away']) {
      let ps = [];
      for (let j = index; j >= 0; j--) {
        const unique = [
          ...new Map(
            (events[j].on_court?.[side]?.players || [])
              .filter((p) => p.id && !used.has(p.id))
              .map((p) => [p.id, p])
          ).values(),
        ];
        if (unique.length === 5) {
          ps = unique;
          carried ||= j !== index;
          break;
        }
      }
      if (!ps.length) {
        missing = true;
        ps = Array.from({ length: 5 }, (_, i) => ({
          id: `unknown-${side}-${i}`,
          full_name: 'Unconfirmed',
          unknown: true,
        }));
      }
      for (const p of ps) {
        used.add(p.id);
        players.push({ ...p, side });
      }
    }
    return { players, carried, missing };
  }
  window.NBACenterModel = { normalize, playerStats, courtLineup };
  async function api(params) {
    const r = await fetch('/api/nba?' + new URLSearchParams(params), {
      signal: AbortSignal.timeout(30000),
      credentials: 'same-origin',
    });
    let v;
    try {
      v = await r.json();
    } catch {
      throw Error('The NBA connection is unavailable. Retry in a moment.');
    }
    if (!r.ok) throw Error(v.error || 'NBA feed unavailable.');
    return v;
  }
  class Center {
    constructor(id, live) {
      this.live = live;
      this.events = [];
      this.index = 0;
      this.selected = '';
      this.generation = 0;
      this.playing = false;
      this.ready = false;
      this.busy = false;
      this.follow = true;
      this.points = new Map();
      this.lastPoll = 0;
      this.pausedProgress = 1;
      this.duration = 4800;
      this.speed = 1;
      const legacy = document.getElementById(id);
      this.wasActive = legacy.classList.contains('active');
      legacy.id = 'legacy-' + id;
      legacy.classList.remove('active');
      legacy.hidden = true;
      this.root = make('section', 'view nba-center');
      this.root.id = id;
      legacy.after(this.root);
      this.root.innerHTML = `<div class="sectionhead nba-heading"><div><span class="rp-kicker">SPORTRADAR NBA / ${live ? 'LIVE EVENTS' : 'REPLAY ROOM'}</span><h2>${live ? 'Live Game Center' : 'Replay the game.'}</h2><p>Explore the replay one play at a time. Select a player to follow their stats and actions.</p></div><span class="livechip">NBA API CONNECTED</span></div><div class="card nba-picker"><label>Schedule date · US Eastern<input class="formcontrol" type="date" data-n="date"></label><button class="primary" data-n="load">Find games</button><label class="nba-game-label">Matchup<select class="formcontrol" data-n="games"><option>Choose a date</option></select></label><button class="pillbtn" data-n="refresh">Refresh</button><button class="pillbtn" data-n="previous-date">Previous day</button></div><p data-n="status" class="nba-status" role="status" aria-live="polite">Choose a date to load NBA games.</p><div data-n="content"><div class="grid2 nba-layout"><div class="card"><div class="cardtitle"><h3 data-n="title"></h3><span class="nba-badge" data-n="clock"></span></div><div class="nba-score"><span data-n="home"></span><strong data-n="score"></strong><span data-n="away"></span></div><div class="nba-court" data-n="court">${courtSVG}<span class="nba-location" data-n="location" hidden></span><span class="nba-ball" data-n="ball" hidden></span></div><div class="nba-event" data-n="description"></div><div class="nba-controls"><button class="primary" data-n="play">▶ Play</button><button class="pillbtn" data-n="prev">‹ Previous</button><button class="pillbtn" data-n="next">Next ›</button><label>Speed <select class="formcontrol" data-n="speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label>${live ? '<button class="pillbtn" data-n="latest">Follow latest</button>' : ''}</div><input type="range" min="0" max="0" value="0" data-n="seek" aria-label="Seek to game event"><div class="nba-meta"><span data-n="progress"></span><span data-n="possession"></span></div><p class="secinfo">A dashed circle marks the recorded event location. Ball paths and player movement are estimates, not live tracking data.</p><p class="secinfo" data-n="lineup-note"></p></div><div class="card"><div class="cardtitle"><h3>Play-by-play</h3><span data-n="feed-tag" class="subtle"></span></div><div class="nba-timeline" data-n="timeline"></div></div></div><div class="card nba-player-card"><div class="cardtitle"><h3>Follow a player</h3><span class="nba-badge">STATS THROUGH SELECTED EVENT</span></div><label>Player <select data-n="player" class="formcontrol"></select></label><p data-n="player-info"></p><div data-n="stats" class="nba-stats"></div><div data-n="actions" class="nba-actions"></div></div></div><p class="secinfo">${live ? 'Updates every 30 seconds while this page is visible. Polling is subject to feed availability and API limits.' : 'Choose a historical date to retrieve a full game directly from the NBA API.'} Source: Sportradar NBA v8.</p>`;
      this.n = (k) => this.root.querySelector(`[data-n="${k}"]`);
      this.n('date').value = live ? easternDate() : '2025-10-21';
      this.n('load').onclick = () => this.loadSchedule();
      this.n('previous-date').onclick = () => {
        const d = new Date(this.n('date').value + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() - 1);
        this.n('date').value = d.toISOString().slice(0, 10);
        this.loadSchedule();
      };
      this.n('refresh').onclick = () =>
        this.events.length ? this.loadGame(false) : this.loadSchedule();
      this.n('games').onchange = (e) => {
        this.gameId = e.target.value;
        this.scheduledGame = this.games?.find((g) => g.id === this.gameId);
        this.loadGame(true);
      };
      this.n('player').onchange = (e) => {
        this.selected = e.target.value;
        this.renderPlayer();
        this.highlight();
      };
      this.n('seek').oninput = (e) => this.seek(+e.target.value);
      this.n('prev').onclick = () => this.seek(this.index - 1);
      this.n('next').onclick = () => this.seek(this.index + 1);
      this.n('play').onclick = () => this.toggle();
      this.n('speed').onchange = () => {
        const running = this.playing;
        this.pause();
        this.speed = +this.n('speed').value;
        if (running) this.toggle();
      };
      if (live)
        this.n('latest').onclick = () => {
          this.pause();
          this.follow = true;
          this.index = this.events.length - 1;
          this.render();
        };
      this.setupArena();
      this.setupGuide();
      ReplayModes.attach(this);
      this.emptyCourt('Choose a date to load game information.');
      new MutationObserver(() => {
        if (this.root.classList.contains('active')) {
          if (!this.ready) this.loadSchedule();
        } else {
          this.pause();
          if (this.busy && !this.events.length) {
            this.generation++;
            this.busy = false;
            this.ready = false;
            this.finishLoad?.();
          }
        }
      }).observe(this.root, { attributes: true, attributeFilter: ['class'] });
      if (live)
        setInterval(() => {
          if (!this.root.classList.contains('active') || document.hidden || this.busy) return;
          const age = Date.now() - this.lastPoll;
          if (this.events.length) {
            if (
              age >= 30000 &&
              this.gameId &&
              !['closed', 'complete', 'cancelled'].includes(this.data?.status)
            )
              this.loadGame(false);
            return;
          }
          if (this.n('date').value !== easternDate()) return;
          const tip = Date.parse(this.scheduledGame?.scheduled);
          const waiting = !this.games?.length || (Number.isFinite(tip) && tip > Date.now());
          if (age >= (waiting ? 300000 : 30000)) this.loadSchedule();
        }, 30000);
    }
    emptyCourt(message, game = this.scheduledGame) {
      this.pause();
      this.scene = null;
      this.moment = null;
      ReplayModes.onEvent(this);
      if (this.trail) this.trail.setAttribute('d', '');
      this.n('moment').hidden = false;
      this.n('moment').style.visibility = 'visible';
      this.n('moment').className = 'arena-event';
      this.n('moment').replaceChildren(make('span', '', '◉'), make('p', '', message));
      this.n('content').hidden = false;
      this.location = null;
      this.actor = null;
      for (const v of this.points.values()) v.el.remove();
      this.points.clear();
      this.n('court')
        .querySelectorAll('.nba-person')
        .forEach((el) => el.remove());
      this.n('location').hidden = true;
      this.n('ball').hidden = true;
      this.n('title').textContent = game
        ? `${game.away.name} — ${game.home.name}`
        : 'NBA Game Center';
      for (const side of ['home', 'away']) {
        this.n(side).replaceChildren();
        if (game) {
          media.register(game[side], 'team');
          this.n(side).append(media.label(game[side], 'team', game[side].alias || game[side].name));
        } else this.n(side).textContent = side === 'home' ? 'Home' : 'Away';
        for (let i = 0; i < 5; i++) {
          const el = make('button', 'nba-person unconfirmed' + (side === 'away' ? ' away' : ''));
          el.disabled = true;
          el.append(make('span', '', '?'));
          el.style.left = (side === 'home' ? 22 + (i % 2) * 10 : 68 + (i % 2) * 10) + '%';
          el.style.top = 15 + i * 17 + '%';
          el.setAttribute('aria-label', 'Lineup unavailable');
          this.n('court').append(el);
        }
      }
      this.n('score').textContent =
        game && game.home_points != null
          ? `${game.home_points} : ${game.away_points ?? '—'}`
          : '— : —';
      this.n('clock').textContent = game?.status?.toUpperCase() || 'WAITING';
      this.n('description').textContent = message;
      this.n('progress').textContent = game?.scheduled
        ? 'Tip-off · ' + formatTipOff(game.scheduled)
        : '';
      this.n('possession').textContent = '';
      this.n('lineup-note').textContent =
        '5 home · 5 away · ? = lineup not yet supplied. No player positions or actions are invented.';
      this.n('timeline').replaceChildren(make('p', 'api-message', message));
      this.n('feed-tag').textContent = 'Awaiting events';
      this.n('player').replaceChildren(make('option', '', 'No recorded lineup yet'));
      this.n('player-info').textContent =
        'Player statistics appear when recorded events are available.';
      this.n('stats').replaceChildren();
      this.n('actions').replaceChildren();
      for (const k of ['play', 'prev', 'next', 'seek', 'player', 'quarter', 'replay-one'])
        this.n(k).disabled = true;
      if (this.live) this.n('latest').disabled = true;
    }
    setupArena() {
      const court = this.n('court'),
        stage = make('div', 'arena-stage flat'),
        controls = make('div', 'arena-controls');
      court.before(controls, stage);
      stage.append(court);
      controls.append(make('span', '', 'PLAY VISUALIZATION · 5 × 5'));
      const camera = make('button', '', '3D / Overhead');
      camera.type = 'button';
      camera.setAttribute('aria-pressed', 'false');
      camera.onclick = () => {
        const flat = stage.classList.toggle('flat');
        camera.setAttribute('aria-pressed', String(!flat));
      };
      controls.append(camera);
      for (const side of ['left', 'right']) court.append(make('span', 'court-net ' + side));
      const fx = make('div', 'arena-flash');
      fx.dataset.n = 'flash';
      court.append(fx);
      const trail = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      trail.setAttribute('viewBox', '0 0 100 100');
      trail.setAttribute('preserveAspectRatio', 'none');
      trail.classList.add('arena-trail');
      trail.innerHTML = '<path></path>';
      court.append(trail);
      this.trail = trail.querySelector('path');
      const banner = make('div', 'arena-event');
      banner.dataset.n = 'moment';
      stage.after(banner);
      const filters = make('div', 'moment-tags');
      for (const [k, label] of [
        ['all', 'All'],
        ['made', 'Points'],
        ['miss', 'Missed shots'],
        ['foul', 'Fouls'],
        ['defense', 'Defense'],
        ['injury', 'Injuries'],
      ]) {
        const b = make('button', k === 'all' ? 'active' : '', label);
        b.type = 'button';
        b.onclick = () => {
          filters.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
          this.eventFilter = k;
          this.filterTimeline();
        };
        filters.append(b);
      }
      this.n('timeline').before(filters);
    }
    filterTimeline() {
      this.n('timeline')
        .querySelectorAll('button')
        .forEach((b, i) => {
          const kind = CourtStudio.classify(this.events[i]).kind,
            k = this.eventFilter || 'all';
          b.hidden = !(
            k === 'all' ||
            k === kind ||
            (k === 'defense' && ['steal', 'block', 'rebound'].includes(kind))
          );
        });
      const old = this.n('timeline').querySelector('.filter-empty');
      if (old) old.remove();
      if (this.events.length && !this.n('timeline').querySelector('button:not([hidden])'))
        this.n('timeline').append(
          make('p', 'secinfo filter-empty', 'No events of this type were recorded.')
        );
    }
    showMoment(e) {
      const info = CourtStudio.classify(e);
      this.moment = info;
      const banner = this.n('moment');
      banner.className = 'arena-event ' + info.kind;
      const text = make('div');
      text.append(make('h3', '', info.title), make('p', '', info.explain));
      const actor = this.roster?.get(this.actor);
      if (actor) text.append(make('small', '', actor.full_name));
      const extras = [];
      if ((e.statistics || []).some((s) => s.type === 'assist')) extras.push('Assists');
      if ((e.statistics || []).some((s) => s.type === 'block')) extras.push('Blocks');
      if (extras.length) text.append(make('small', '', extras.join(' · ')));
      banner.replaceChildren(make('span', '', info.icon), text);
      const old = this.n('flash'),
        fresh = make('div', 'arena-flash');
      fresh.dataset.n = 'flash';
      old.replaceWith(fresh);
      for (const [id, v] of this.points) {
        v.el.classList.toggle('actor', id === this.actor);
        v.el.dataset.action = id === this.actor ? info.kind : '';
      }
    }
    active() {
      return this.root.classList.contains('active') && !document.hidden;
    }
    pause() {
      if (this.playing)
        this.pausedProgress = Math.min(
          1,
          (performance.now() - this.animationStart) / (this.duration / this.speed)
        );
      this.playing = false;
      clearTimeout(this.timer);
      this.n('play').textContent = '▶ Play';
      this.n('play').setAttribute('aria-pressed', 'false');
    }
    scheduleNext() {
      clearTimeout(this.timer);
      const remaining = Math.max(
        30,
        this.duration / this.speed - (performance.now() - this.animationStart)
      );
      this.timer = setTimeout(() => {
        if (!this.active()) {
          this.pause();
          return;
        }
        if (this.index >= this.events.length - 1) {
          this.pause();
          return;
        }
        this.index++;
        if (this.n('skip').checked) {
          while (
            this.index < this.events.length - 1 &&
            /timeout|lineupchange|substitution|stoppage|review/.test(
              this.events[this.index].event_type || ''
            )
          )
            this.index++;
        }
        this.render();
        this.scheduleNext();
      }, remaining);
    }
    toggle() {
      if (!this.events.length) return;
      if (this.playing) {
        this.pause();
        return;
      }
      this.follow = false;
      if (this.index >= this.events.length - 1) {
        this.index = 0;
        this.pausedProgress = 1;
      }
      this.playing = true;
      this.n('play').textContent = 'Ⅱ Pause';
      this.n('play').setAttribute('aria-pressed', 'true');
      if (this.pausedProgress >= 1) this.render();
      else
        this.animationStart =
          performance.now() - this.pausedProgress * (this.duration / this.speed);
      this.scheduleNext();
    }
    seek(i) {
      this.pause();
      this.follow = false;
      this.index = Math.max(0, Math.min(this.events.length - 1, i));
      this.lastRenderedIndex = null;
      this.render();
    }
    status(text, error = false) {
      this.n('status').textContent = text;
      this.n('status').classList.toggle('nba-error', error);
    }
    loading(message) {
      this.emptyCourt('');
      const moment = this.n('moment');
      moment.replaceChildren();
      this.status('');
      this.finishLoad = beginLoading(moment, message);
    }
    async loadSchedule() {
      const token = ++this.generation;
      this.ready = true;
      this.busy = true;
      this.pause();
      this.gameId = null;
      this.events = [];
      this.scheduledGame = null;
      this.loading('Loading NBA schedule…');
      this.n('games').replaceChildren();
      try {
        const r = await api({ type: 'schedule', date: this.n('date').value });
        if (token !== this.generation) return;
        const games = r.data.games || [];
        this.games = games;
        if (!games.length) {
          this.emptyCourt(
            'No NBA games on this date. Choose Previous day or select another date.',
            null
          );
          this.status('No NBA games returned for this date. Choose another date.');
          return;
        }
        for (const g of games) {
          const o = make(
            'option',
            '',
            `${g.away.alias || g.away.name} @ ${g.home.alias || g.home.name} · ${g.status}`
          );
          o.value = g.id;
          this.n('games').append(o);
        }
        const selected =
          games.find((g) => ['inprogress', 'halftime'].includes(g.status)) ||
          games.find((g) => ['closed', 'complete'].includes(g.status)) ||
          games[0];
        this.scheduledGame = selected;
        this.n('games').value = selected.id;
        this.gameId = selected.id;
        this.busy = false;
        await this.loadGame(true);
      } catch (e) {
        if (token === this.generation) {
          this.emptyCourt(e.message + ' Use Find games to retry.', null);
          this.status(e.message, true);
        }
      } finally {
        if (token === this.generation) {
          this.busy = false;
          this.finishLoad?.();
        }
        this.lastPoll = Date.now();
      }
    }
    async loadGame(reset) {
      const id = this.gameId;
      if (!id) return;
      const token = ++this.generation;
      this.busy = true;
      if (reset) {
        this.events = [];
        this.loading(this.live ? 'Loading game data…' : 'Preparing replay…');
      }
      try {
        if (
          ['scheduled', 'created', 'postponed', 'cancelled'].includes(this.scheduledGame?.status)
        ) {
          this.emptyCourt(
            'Game ' + this.scheduledGame.status + '. Recorded plays will appear when available.'
          );
          this.status('No live play-by-play yet. Choose a completed game to view its replay.');
          return;
        }
        const r = await api({ type: 'pbp', game: id });
        if (token !== this.generation || id !== this.gameId) return;
        const oldId = this.events[this.index]?.id;
        this.data = r.data;
        this.events = normalize(r.data);
        if (!this.events.length) {
          this.emptyCourt(
            `Game status: ${r.data.status || 'scheduled'}. Play-by-play is not available yet.`,
            { ...this.scheduledGame, ...r.data }
          );
          this.status('Waiting for recorded game events.');
          return;
        }
        if (reset) {
          this.follow = this.live;
          this.index = this.live ? this.events.length - 1 : 0;
          this.selected = '';
          for (const v of this.points.values()) v.el.remove();
          this.points.clear();
          this.n('court')
            .querySelectorAll('.nba-person')
            .forEach((el) => el.remove());
        } else
          this.index =
            this.live && this.follow
              ? this.events.length - 1
              : Math.max(
                  0,
                  this.events.findIndex((e) => e.id === oldId)
                );
        this.roster = new Map();
        for (const e of this.events) {
          for (const side of ['home', 'away'])
            for (const p of e.on_court?.[side]?.players || [])
              this.roster.set(p.id, { ...p, side });
          for (const s of e.statistics || [])
            if (s.player && !this.roster.has(s.player.id))
              this.roster.set(s.player.id, {
                ...s.player,
                side: s.team?.id === this.data.home.id ? 'home' : 'away',
              });
        }
        this.scenes = [];
        this.events.forEach((event, i) =>
          this.scenes.push(
            ReplayMotion.plan(
              this.events,
              i,
              this.data,
              courtLineup(this.events, i).players,
              this.scenes[i - 1]
            )
          )
        );
        this.n('player').replaceChildren();
        for (const p of this.roster.values()) {
          media.register(p);
          const o = make('option', '', `${p.full_name} · ${this.data[p.side].alias}`);
          o.value = p.id;
          this.n('player').append(o);
        }
        if (!this.roster.has(this.selected)) this.selected = this.roster.keys().next().value || '';
        this.n('player').value = this.selected;
        this.n('court')
          .querySelectorAll('.nba-person.unconfirmed')
          .forEach((el) => el.remove());
        for (const k of ['play', 'seek', 'player', 'quarter', 'replay-one'])
          this.n(k).disabled = false;
        if (this.live) this.n('latest').disabled = false;
        this.n('content').hidden = false;
        this.buildTimeline();
        this.render();
        this.status(
          `${this.data.status.toUpperCase()} · ${this.events.length} recorded events · ${r.fetchedAt ? 'Retrieved ' + new Date(r.fetchedAt).toLocaleTimeString('en-US') : 'Project NBA archive'}${this.live ? ' · Auto-refresh every 30s' : ''}`
        );
      } catch (e) {
        if (token === this.generation) {
          if (!this.events.length)
            this.emptyCourt(e.message + ' Retry with Refresh or choose another date.');
          this.status(
            e.message + (this.events.length ? ' Showing last successful data.' : ''),
            true
          );
          this.lastPoll = Date.now() + 30000;
        }
      } finally {
        if (token === this.generation) {
          this.busy = false;
          this.finishLoad?.();
        }
        this.lastPoll = Math.max(this.lastPoll, Date.now());
      }
    }
    buildTimeline() {
      const list = this.n('timeline');
      list.replaceChildren();
      this.events.forEach((e, i) => {
        const b = make('button', 'nba-event-row');
        b.type = 'button';
        b.append(
          make('time', '', `${e.periodLabel} ${e.clock || '—'}`),
          make(
            'span',
            '',
            (this.roster.get(this.scenes[i]?.actor)?.full_name || e.attribution?.name || '') +
              ' · ' +
              CourtStudio.classify(e).title
          ),
          make('b', '', `${e.home_points ?? '—'}–${e.away_points ?? '—'}`)
        );
        const actor = this.roster.get(this.scenes[i]?.actor);
        if (actor) b.querySelector('span').append(media.avatar(actor));
        b.onclick = () => this.seek(i);
        list.append(b);
      });
      this.filterTimeline();
    }
    render() {
      const e = this.events[this.index];
      if (!e) return;
      this.animationStart = performance.now();
      this.pausedProgress = this.playing ? 0 : 1;
      this.n('title').textContent =
        `${this.data.away.market || ''} ${this.data.away.name} at ${this.data.home.market || ''} ${this.data.home.name}`;
      for (const side of ['home', 'away']) {
        media.register(this.data[side], 'team');
        this.n(side).replaceChildren(media.label(this.data[side], 'team', this.data[side].alias));
      }
      this.n('score').textContent = `${e.home_points ?? '—'} : ${e.away_points ?? '—'}`;
      this.n('clock').textContent = `${e.periodLabel} · ${e.clock_decimal || e.clock || '—'}`;
      this.n('description').textContent = 'Original play: ' + (e.description || e.event_type);
      this.n('description').classList.toggle(
        'nba-foul',
        /foul|stoppage|review/i.test(e.event_type)
      );
      this.n('progress').textContent = `Event ${this.index + 1} / ${this.events.length}`;
      this.n('possession').textContent = e.possession
        ? 'Possession after play: ' + e.possession.name
        : 'Possession not supplied';
      this.n('feed-tag').textContent = this.live
        ? this.follow
          ? 'Following latest'
          : 'Reviewing earlier event'
        : 'Recorded events';
      this.n('seek').max = this.events.length - 1;
      this.n('seek').value = this.index;
      this.n('prev').disabled = this.index === 0;
      this.n('next').disabled = this.index === this.events.length - 1;
      this.n('timeline')
        .querySelectorAll('button')
        .forEach((b, i) => {
          b.classList.toggle('current', i === this.index);
          if (i === this.index) b.setAttribute('aria-current', 'step');
          else b.removeAttribute('aria-current');
        });
      const loc = e.location;
      this.location =
        loc &&
        Number.isFinite(loc.coord_x) &&
        Number.isFinite(loc.coord_y) &&
        loc.coord_x >= 0 &&
        loc.coord_x <= 1128 &&
        loc.coord_y >= 0 &&
        loc.coord_y <= 600
          ? { x: (loc.coord_x / 1128) * 100, y: (loc.coord_y / 600) * 100 }
          : null;
      this.n('location').hidden = !this.location;
      if (this.location) {
        this.n('location').style.left = this.location.x + '%';
        this.n('location').style.top = this.location.y + '%';
        this.n('location').title = 'Recorded event location';
      }
      this.actor = (e.statistics || []).find((s) =>
        [
          'fieldgoal',
          'freethrow',
          'turnover',
          'rebound',
          'personalfoul',
          'offensivefoul',
          'steal',
          'block',
          'assist',
        ].includes(s.type)
      )?.player?.id;
      this.shot = (e.statistics || []).find(
        (s) => s.type === 'fieldgoal' || s.type === 'freethrow'
      );
      this.basket = e.attribution?.team_basket;
      const { players: lineup, carried, missing } = courtLineup(this.events, this.index);
      this.scene = this.scenes[this.index];
      this.previousScene = this.scenes[this.index - 1];
      this.duration = this.scene.duration;
      this.actor = this.scene.actor;
      this.shot = this.scene.shot;
      this.basket = this.scene.basket;
      this.n('lineup-note').textContent =
        `5 home · 5 away${missing ? ' · Unconfirmed slots shown as ?; lineup not supplied' : carried ? ' · Last complete recorded lineups' : ' · Recorded event lineups'}. Marker positions are estimated.`;

      for (const [id, v] of this.points)
        if (!lineup.some((p) => p.id === id)) {
          v.el.remove();
          this.points.delete(id);
        }
      lineup.forEach((p, i) => {
        let v = this.points.get(p.id);
        if (!v) {
          const el = make('button', 'nba-person');
          el.type = 'button';
          el.disabled = !!p.unknown;
          el.classList.toggle('unconfirmed', !!p.unknown);
          el.append(
            make('span', '', p.unknown ? '?' : p.jersey_number || '•'),
            make('small', '', p.full_name.split(' ').slice(-1)[0])
          );
          el.onclick = () => {
            this.selected = p.id;
            this.n('player').value = p.id;
            this.highlight();
            this.renderPlayer();
          };
          el.setAttribute('aria-label', 'Follow player: ' + p.full_name);
          this.n('court').append(el);
          v = { el, current: null };
          this.points.set(p.id, v);
        }
        v.p = p;
        v.i = i;
        v.from = v.current;
        v.el.classList.toggle('away', p.side === 'away');
      });
      this.showMoment(e);
      this.updateGuide();
      ReplayModes.onEvent(this);
      this.highlight();
      this.renderPlayer();
      this.lastResult = null;
      this.animate(performance.now());
    }
    highlight() {
      for (const [id, v] of this.points) {
        v.el.classList.toggle('selected', id === this.selected);
        v.el.setAttribute('aria-pressed', String(id === this.selected));
      }
    }
    renderPlayer() {
      if (this.mode === 'analytics') ReplayModes.analytics(this);
      const p = this.roster?.get(this.selected);
      this.n('player-info').replaceChildren();
      if (p)
        this.n('player-info').append(
          media.label(p, 'player', p.full_name),
          document.createTextNode(
            ' · ' +
              (this.points.has(p.id) ? 'On court in displayed lineup' : 'Not in displayed lineup')
          )
        );
      else this.n('player-info').textContent = 'No player information';
      const stats = this.n('stats');
      stats.replaceChildren();
      for (const [key, value] of Object.entries(
        playerStats(this.events.slice(0, this.index + 1), this.selected)
      )) {
        const cell = make('div');
        cell.append(
          make(
            'small',
            '',
            Object.values(CourtStudio.definitions).find((d) => d[2] === key)?.[0] ||
              { FG: 'Field goals', FT: 'Free throws', '3PT': '3 points' }[key] ||
              key
          ),
          make('strong', '', String(value))
        );
        stats.append(cell);
      }
      const actions = this.n('actions');
      actions.replaceChildren();
      const history = this.events
        .slice(0, this.index + 1)
        .map((e, i) => ({ e, i }))
        .filter((v) => (v.e.statistics || []).some((s) => s.player?.id === this.selected));
      for (const { e, i } of history.slice(-8).reverse()) {
        const b = make(
          'button',
          'nba-action',
          `${e.periodLabel} ${e.clock} · ${CourtStudio.classify(e).title}`
        );
        b.onclick = () => this.seek(i);
        actions.append(b);
      }
      if (!history.length)
        actions.textContent = 'No statistical actions recorded for this player up to this event.';
    }
    animate(now) {
      if (!this.events.length || !this.scene || !this.active()) return;
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const t = reduced
        ? 1
        : this.playing
          ? Math.min(1, (now - this.animationStart) / (this.duration / this.speed))
          : this.pausedProgress;
      const frame = ReplayMotion.sample(this.scene, this.previousScene, t);
      ReplayModes.frame(this, t, frame, reduced);
      for (const [id, v] of this.points) {
        const p = frame.positions.get(id);
        if (!p) continue;
        v.current = p;
        v.el.style.left = p.x + '%';
        v.el.style.top = p.y + '%';
        v.el.classList.toggle('has-ball', frame.owner === id);
        const jump =
          this.scene.shot && id === this.actor && !reduced && this.playing
            ? Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.48) / 0.25))) * -7
            : 0;
        v.el.style.setProperty('--jump', jump + 'px');
      }
      this.n('ball').hidden = !frame.ball;
      if (frame.ball) {
        this.n('ball').style.left = frame.ball.x + '%';
        this.n('ball').style.top = frame.ball.y + '%';
      }
      this.trail.setAttribute('d', frame.trail);
      this.n('phase').textContent = frame.phase;
      this.n('beat-fill').style.transform = `scaleX(${t})`;
      this.n('court').dataset.phase = frame.result
        ? 'result'
        : this.scene.dead
          ? 'stopped'
          : 'action';
      const phaseIndex = frame.result ? 2 : t < 0.42 ? 0 : 1;
      this.n('beats')
        .querySelectorAll('span')
        .forEach((el, i) => el.classList.toggle('active', i === phaseIndex));
      if (this.lastResult !== frame.result) {
        this.lastResult = frame.result;
        const e = this.events[this.index],
          before = this.events[this.index - 1];
        const score =
          frame.result || !before || before.periodSequence !== e.periodSequence ? e : before;
        this.n('score').textContent = `${score.home_points ?? '—'} : ${score.away_points ?? '—'}`;
        this.n('moment').classList.toggle('awaiting-result', !frame.result);
        this.n('moment').style.visibility = frame.result ? 'visible' : 'hidden';
        this.n('location').hidden = !this.location || (!frame.result && t < 0.42);
        if (frame.result && this.playing && !reduced) {
          this.n('flash').className = 'arena-flash ' + this.moment.kind;
        }
      }
    }
    setupGuide() {
      const guide = make('div', 'replay-guide');
      guide.innerHTML =
        '<div class="replay-guide-top"><b>Inside the game</b><span>Play-by-play reconstruction</span></div><p>Select a period → press play → and select a player to follow. The score updates at the end of each play.</p><div class="replay-tools"><label>Period <select data-n="quarter" class="formcontrol"><option>—</option></select></label><button data-n="replay-one" class="pillbtn">Replay this play</button><label class="replay-check"><input data-n="skip" type="checkbox"> Skip timeouts and substitutions</label></div>';
      this.n('content').prepend(guide);
      this.root.querySelector('.nba-controls').append(this.n('replay-one'));
      this.n('quarter').onchange = (e) => this.seek(+e.target.value);
      this.n('replay-one').onclick = () => {
        if (!this.events.length) return;
        this.pause();
        this.playing = true;
        this.follow = false;
        this.n('play').textContent = 'Ⅱ Pause';
        this.n('play').setAttribute('aria-pressed', 'true');
        this.render();
        clearTimeout(this.timer);
        this.timer = setTimeout(() => {
          this.pausedProgress = 1;
          this.playing = false;
          this.pause();
          this.animate(performance.now());
        }, this.duration / this.speed);
      };
      const phase = make('div', 'replay-phase');
      phase.innerHTML =
        '<div data-n="beats" class="replay-beats"><span>Setup</span><span>Action</span><span>Result</span></div><div class="replay-beat-track"><i data-n="beat-fill"></i></div><strong data-n="phase">Choose a play</strong><p data-n="bridge"></p>';
      this.n('moment').before(phase);
      const legend = make('div', 'replay-legend');
      legend.innerHTML =
        '<span><i class="team-home"></i> <b data-n="legend-home">Home</b></span><span><i class="team-away"></i> <b data-n="legend-away">Away</b></span><span><i class="ball-key"></i> Ball</span><span>◎ Recorded location</span>';
      this.n('court').parentElement.before(legend);
    }
    updateGuide() {
      const e = this.events[this.index];
      const periods = [
        ...new Map(
          this.events.map((v, i) => [
            v.periodLabel,
            this.events.findIndex((x) => x.periodLabel === v.periodLabel),
          ])
        ).entries(),
      ];
      if (
        this.n('quarter').options.length !== periods.length ||
        this.n('quarter').options[0]?.textContent !== periods[0]?.[0]
      ) {
        this.n('quarter').replaceChildren(
          ...periods.map(([label, i]) => {
            const o = make('option', '', label);
            o.value = i;
            return o;
          })
        );
      }
      this.n('quarter').value = this.events.findIndex((x) => x.periodLabel === e.periodLabel);
      const scene = this.scene;
      const name = this.roster.get(scene.actor)?.full_name || e.attribution?.name || '';
      this.n('bridge').textContent = scene.dead
        ? 'Stoppages are shortened. Only recorded passes and actions are shown.'
        : `${name}${name ? ' · ' : ''}${scene.gap ? scene.gap + ' seconds of game time in ' : ''}${(scene.duration / 1000).toFixed(1)} seconds. Paths between positions are estimated.`;
      for (const side of ['home', 'away'])
        this.n('legend-' + side).textContent = this.data[side].alias;
      const active = this.n('timeline').querySelector('[aria-current="step"]');
      if (active) {
        const list = this.n('timeline');
        if (
          active.offsetTop - list.offsetTop < list.scrollTop ||
          active.offsetTop - list.offsetTop >
            list.scrollTop + list.clientHeight - active.offsetHeight
        )
          list.scrollTop = active.offsetTop - list.offsetTop - list.clientHeight / 3;
      }
    }
  }
  const centers = [new Center('replays', false), new Center('live', true)];
  let initial =
    centers.find((c) => c.wasActive) || centers.find((c) => '#' + c.root.id === location.hash);
  if (initial) navigate(initial.root.id);
  function hash() {
    if (['#live', '#replays'].includes(location.hash)) navigate(location.hash.slice(1));
  }
  window.addEventListener('hashchange', hash);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) centers.forEach((c) => c.pause());
  });
  function frame(now) {
    centers.forEach((c) => c.animate(now));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
