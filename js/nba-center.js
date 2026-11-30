(() => {
    'use strict';
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls)
        e.className = cls; if (text !== undefined)
        e.textContent = text; return e; };
    const media = window.NBAIdentity;
    function teamPalette(team) {
        const stored = window.IQExtra?.teams.find(t => t.id === team?.id || t.alias === team?.alias);
        const colors = team?.team_colors || stored?.team_colors || [];
        return ['primary', 'secondary'].map(type => colors.find(c =>
            c.type === type && /^#[0-9a-f]{6}$/i.test(c.hex_color))?.hex_color);
    }
    const rgb = hex => hex.slice(1).match(/../g).map(pair => parseInt(pair, 16));
    function jerseyInk(color) {
        const [r, g, b] = rgb(color).map(n => {
            const v = n / 255;
            return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
        });
        return .2126 * r + .7152 * g + .0722 * b > .179 ? '#000000' : '#ffffff';
    }
    function applyCourtColors(root, game) {
        const [home = '#007dc3'] = teamPalette(game.home);
        const [primary = '#ce1141', secondary] = teamPalette(game.away);
        const base = rgb(home);
        const away = [primary, secondary].find(color => color &&
            Math.hypot(...rgb(color).map((channel, i) => channel - base[i])) >= 115) || jerseyInk(home);
        for (const [side, fill] of [['home', home], ['away', away]]) {
            root.style.setProperty('--' + side + '-jersey', fill);
            root.style.setProperty('--' + side + '-ink', jerseyInk(fill));
        }
    }
    const easternDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const courtSVG = '<svg viewBox="0 0 1128 600" aria-hidden="true"><rect width="1128" height="600" fill="#c58a55"/><g stroke="#fce5c9" stroke-width="3" fill="none"><rect x="2" y="2" width="1124" height="596"/><path d="M564 0V600M0 204H228V396H0M1128 204H900V396H1128M0 36H170A285 285 0 0 1 170 564H0M1128 36H958A285 285 0 0 0 958 564H1128M48 264V336M1080 264V336"/><circle cx="564" cy="300" r="72"/><circle cx="228" cy="300" r="72"/><circle cx="900" cy="300" r="72"/><circle cx="63" cy="300" r="9"/><circle cx="1065" cy="300" r="9"/></g></svg>';
    function normalize(data) { const seen = new Map(); for (const p of data.periods || [])
        for (const e of p.events || [])
            seen.set(e.id, { ...e, periodLabel: p.type === 'overtime' ? 'OT ' + p.number : 'Q' + p.number, periodSequence: p.sequence ?? p.number }); return [...seen.values()].sort((a, b) => a.periodSequence - b.periodSequence || (a.sequence || 0) - (b.sequence || 0)); }
    function playerStats(events, id) { const s = { PTS: 0, REB: 0, AST: 0, STL: 0, BLK: 0, PF: 0, TO: 0, 'FG': '', '3PT': '', FT: '' }; let fg = 0, fga = 0, th = 0, tha = 0, ft = 0, fta = 0; for (const e of events)
        for (const v of e.statistics || []) {
            if (v.player?.id !== id)
                continue;
            if (v.type === 'fieldgoal') {
                fga++;
                if (v.three_point_shot)
                    tha++;
                if (v.made) {
                    fg++;
                    if (v.three_point_shot)
                        th++;
                    s.PTS += v.points ?? (v.three_point_shot ? 3 : 2);
                }
            }
            else if (v.type === 'freethrow') {
                fta++;
                if (v.made) {
                    ft++;
                    s.PTS += v.points ?? 1;
                }
            }
            else {
                const key = { rebound: 'REB', assist: 'AST', steal: 'STL', block: 'BLK', personalfoul: 'PF', offensivefoul: 'PF', turnover: 'TO' }[v.type];
                if (key)
                    s[key]++;
            }
        } s.FG = `${fg}/${fga}`; s['3PT'] = `${th}/${tha}`; s.FT = `${ft}/${fta}`; return s; }
    function courtLineup(events, index) { const players = [], used = new Set(); let carried = false, missing = false; for (const side of ['home', 'away']) {
        let ps = [];
        for (let j = index; j >= 0; j--) {
            const unique = [...new Map((events[j].on_court?.[side]?.players || []).filter(p => p.id && !used.has(p.id)).map(p => [p.id, p])).values()];
            if (unique.length === 5) {
                ps = unique;
                carried ||= j !== index;
                break;
            }
        }
        if (!ps.length) {
            missing = true;
            ps = Array.from({ length: 5 }, (_, i) => ({ id: `unknown-${side}-${i}`, full_name: 'Unconfirmed', unknown: true }));
        }
        for (const p of ps) {
            used.add(p.id);
            players.push({ ...p, side });
        }
    } return { players, carried, missing }; }
    window.NBACenterModel = { normalize, playerStats, courtLineup };
    async function api(params) { const r = await NBAData.fetch('/api/nba?' + new URLSearchParams(params), { credentials: 'same-origin' }); let v; try {
        v = await r.json();
    }
    catch {
        throw Error('The NBA connection is unavailable. Retry in a moment.');
    } if (!r.ok)
        throw Error(v.error || 'NBA feed unavailable.'); return v; }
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
            this.duration = 3200;
            const legacy = document.getElementById(id);
            this.wasActive = legacy.classList.contains('active');
            legacy.id = 'legacy-' + id;
            legacy.classList.remove('active');
            legacy.hidden = true;
            this.root = make('section', 'view nba-center');
            this.root.id = id;
            legacy.after(this.root);
            this.root.innerHTML = `<div class="sectionhead nba-heading"><div><span class="rp-kicker">SPORTRADAR NBA / ${live ? 'LIVE EVENTS' : 'REPLAY ROOM'}</span><h2>${live ? 'Live Game Center' : 'Replay the game.'}</h2><p>Real scores, recorded lineups and event locations. Tap a player to explore their game.</p></div><span class="livechip">NBA API CONNECTED</span></div><div class="card nba-picker"><label>Schedule date · US Eastern<input class="formcontrol" type="date" data-n="date"></label><button class="primary" data-n="load">Find games</button><label class="nba-game-label">Matchup<select class="formcontrol" data-n="games"><option>Choose a date</option></select></label><button class="pillbtn" data-n="refresh">Refresh</button><button class="pillbtn" data-n="previous-date">Previous day</button></div><p data-n="status" class="nba-status" role="status" aria-live="polite">Choose a date to load NBA games.</p><div data-n="content"><div class="grid2 nba-layout"><div class="card"><div class="cardtitle"><h3 data-n="title"></h3><span class="nba-badge" data-n="clock"></span></div><div class="nba-score"><span data-n="home"></span><strong data-n="score"></strong><span data-n="away"></span></div><div class="nba-court" data-n="court">${courtSVG}<span class="nba-location" data-n="location" hidden></span><span class="nba-ball" data-n="ball" hidden></span></div><div class="nba-event" data-n="description"></div><div class="nba-controls"><button class="primary" data-n="play">▶ Play</button><button class="pillbtn" data-n="prev">‹ Previous</button><button class="pillbtn" data-n="next">Next ›</button><label>Speed <select class="formcontrol" data-n="speed"><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></label>${live ? '<button class="pillbtn" data-n="latest">Follow latest</button>' : ''}</div><input type="range" min="0" max="0" value="0" data-n="seek" aria-label="Seek to game event"><div class="nba-meta"><span data-n="progress"></span><span data-n="possession"></span></div><p class="secinfo">Outlined dot = recorded event location. Player paths and ball flight are reconstructed, not measured tracking. Нэг үйл явдлыг 1× хурданд 3.2 секундээр товчилж дүрслэнэ.</p><p class="secinfo" data-n="lineup-note"></p></div><div class="card"><div class="cardtitle"><h3>Play-by-play</h3><span data-n="feed-tag" class="subtle"></span></div><div class="nba-timeline" data-n="timeline"></div></div></div><div class="card nba-player-card"><div class="cardtitle"><h3>Follow a player</h3><span class="nba-badge">STATS THROUGH SELECTED EVENT</span></div><label>Player <select data-n="player" class="formcontrol"></select></label><p data-n="player-info"></p><div data-n="stats" class="nba-stats"></div><div data-n="actions" class="nba-actions"></div></div></div><p class="secinfo">${live ? 'Updates every 30 seconds while this page is visible. Polling is subject to feed availability and API limits.' : 'Choose a historical date to retrieve a full game directly from the NBA API.'} Source: Sportradar NBA v8.</p>`;
            this.n = k => this.root.querySelector(`[data-n="${k}"]`);
            this.n('date').value = live && NBAData.mode==='live' ? easternDate() : '2025-10-21';
            this.n('load').onclick = () => this.loadSchedule();
            this.n('previous-date').onclick = () => { const d = new Date(this.n('date').value + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); this.n('date').value = d.toISOString().slice(0, 10); this.loadSchedule(); };
            this.n('refresh').onclick = () => this.events.length ? this.loadGame(false) : this.loadSchedule();
            this.n('games').onchange = e => { this.gameId = e.target.value; this.scheduledGame = this.games?.find(g => g.id === this.gameId); this.loadGame(true); };
            this.n('player').onchange = e => { this.selected = e.target.value; this.renderPlayer(); this.highlight(); };
            this.n('seek').oninput = e => this.seek(+e.target.value);
            this.n('prev').onclick = () => this.seek(this.index - 1);
            this.n('next').onclick = () => this.seek(this.index + 1);
            this.n('play').onclick = () => this.toggle();
            this.n('speed').onchange = () => { if (this.playing) {
                this.pause();
                this.toggle();
            } };
            if (live)
                this.n('latest').onclick = () => { this.pause(); this.follow = true; this.index = this.events.length - 1; this.render(); };
            this.setupArena();
            this.emptyCourt('Choose a date to load game information.');
            new MutationObserver(() => { if (this.root.classList.contains('active')) {
                if (!this.ready)
                    this.loadSchedule();
            }
            else
                this.pause(); }).observe(this.root, { attributes: true, attributeFilter: ['class'] });
            setInterval(() => { if (live && this.root.classList.contains('active') && !document.hidden && !this.busy && Date.now() - this.lastPoll >= 30000) {
                if (!this.events.length)
                    this.loadSchedule();
                else if (this.gameId && !['closed', 'complete', 'cancelled'].includes(this.data?.status))
                    this.loadGame(false);
            } }, 30000);
        }
        emptyCourt(message, game = this.scheduledGame) { window.MatchFocus?.clear(this,message); this.pause(); this.moment = null; if (this.trail)
            this.trail.setAttribute('d', ''); this.n('moment').className = 'arena-event'; this.n('moment').replaceChildren(make('span', '', '◉'), make('p', '', message)); this.n('content').hidden = false; this.location = null; this.actor = null; for (const v of this.points.values())
            v.el.remove(); this.points.clear(); this.n('court').querySelectorAll('.nba-person').forEach(el => el.remove()); this.n('location').hidden = true; this.n('ball').hidden = true; this.n('title').textContent = game ? `${game.away.name} — ${game.home.name}` : 'NBA Game Center'; for (const side of ['home', 'away']) {
            this.n(side).replaceChildren();
            if (game) {
                media.register(game[side], 'team');
                this.n(side).append(media.label(game[side], 'team', game[side].alias || game[side].name));
            }
            else
                this.n(side).textContent = side === 'home' ? 'Home' : 'Away';
            for (let i = 0; i < 5; i++) {
                const el = make('button', 'nba-person unconfirmed' + (side === 'away' ? ' away' : ''));
                el.disabled = true;
                el.append(make('span', '', '?'));
                el.style.left = (side === 'home' ? 22 + i % 2 * 10 : 68 + i % 2 * 10) + '%';
                el.style.top = (15 + i * 17) + '%';
                el.setAttribute('aria-label', 'Бүрэлдэхүүн тодорхойгүй');
                this.n('court').append(el);
            }
        } this.n('score').textContent = game && game.home_points != null ? `${game.home_points} : ${game.away_points ?? '—'}` : '— : —'; this.n('clock').textContent = game?.status?.toUpperCase() || 'WAITING'; this.n('description').textContent = message; this.n('progress').textContent = game?.scheduled ? 'Tip-off · ' + new Date(game.scheduled).toLocaleString('en-GB', { timeZone: 'Asia/Ulaanbaatar' }) + ' Ulaanbaatar' : ''; this.n('possession').textContent = ''; this.n('lineup-note').textContent = '5 home · 5 away · ? = lineup not yet supplied. No player positions or actions are invented.'; this.n('timeline').replaceChildren(make('p', 'api-message', message)); this.n('feed-tag').textContent = 'Awaiting events'; this.n('player').replaceChildren(make('option', '', 'No recorded lineup yet')); this.n('player-info').textContent = 'Player statistics appear when recorded events are available.'; this.n('stats').replaceChildren(); this.n('actions').replaceChildren(); for (const k of ['play', 'prev', 'next', 'seek', 'player'])
            this.n(k).disabled = true; if (this.live)
            this.n('latest').disabled = true; }
        setupArena() { const court = this.n('court'), stage = make('div', 'arena-stage'), controls = make('div', 'arena-controls'); court.before(controls, stage); stage.append(court); controls.append(make('span', '', 'ҮЙЛ ЯВДЛЫН ДҮРСЛЭЛ · 5 × 5')); const camera = make('button', '', '3D / Дээрээс'); camera.type = 'button'; camera.setAttribute('aria-pressed', 'true'); camera.onclick = () => { const flat = stage.classList.toggle('flat'); camera.setAttribute('aria-pressed', String(!flat)); }; controls.append(camera); for (const side of ['left', 'right'])
            court.append(make('span', 'court-net ' + side)); const fx = make('div', 'arena-flash'); fx.dataset.n = 'flash'; court.append(fx); const trail = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); trail.setAttribute('viewBox', '0 0 100 100'); trail.setAttribute('preserveAspectRatio', 'none'); trail.classList.add('arena-trail'); trail.innerHTML = '<path></path>'; court.append(trail); this.trail = trail.querySelector('path'); const banner = make('div', 'arena-event'); banner.dataset.n = 'moment'; stage.after(banner); const filters = make('div', 'moment-tags'); for (const [k, label] of [['all', 'Бүгд'], ['made', 'Оноо'], ['miss', 'Алдсан шидэлт'], ['foul', 'Алдаа'], ['defense', 'Хамгаалалт'], ['injury', 'Гэмтэл']]) {
            const b = make('button', k === 'all' ? 'active' : '', label);
            b.type = 'button';
            b.onclick = () => { filters.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b)); this.eventFilter = k; this.filterTimeline(); };
            filters.append(b);
        } this.n('timeline').before(filters); }
        filterTimeline() { this.n('timeline').querySelectorAll('button').forEach((b, i) => { const kind = CourtStudio.classify(this.events[i]).kind, k = this.eventFilter || 'all'; b.hidden = !(k === 'all' || k === kind || (k === 'defense' && ['steal', 'block', 'rebound'].includes(kind))); }); const old = this.n('timeline').querySelector('.filter-empty'); if (old)
            old.remove(); if (this.events.length && !this.n('timeline').querySelector('button:not([hidden])'))
            this.n('timeline').append(make('p', 'secinfo filter-empty', 'Энэ төрлийн үйл явдал бүртгэгдээгүй.')); }
        showMoment(e) { const info = CourtStudio.classify(e); this.moment = info; const banner = this.n('moment'); banner.className = 'arena-event ' + info.kind; const text = make('div'); text.append(make('h3', '', info.title), make('p', '', info.explain)); const actor = this.roster?.get(this.actor); if (actor)
            text.append(make('small', '', actor.full_name)); const extras = []; if ((e.statistics || []).some(s => s.type === 'assist'))
            extras.push('Оновчтой дамжуулалт'); if ((e.statistics || []).some(s => s.type === 'block'))
            extras.push('Хаалт'); if (extras.length)
            text.append(make('small', '', extras.join(' · '))); banner.replaceChildren(make('span', '', info.icon), text); const old = this.n('flash'), fresh = make('div', 'arena-flash ' + info.kind); fresh.dataset.n = 'flash'; old.replaceWith(fresh); for (const [id, v] of this.points) {
            v.el.classList.toggle('actor', id === this.actor);
            v.el.dataset.action = id === this.actor ? info.kind : '';
        } }
        active() { return this.root.classList.contains('active') && !document.hidden; }
        pause() { if (this.playing)
            this.pausedProgress = Math.min(1, (performance.now() - this.animationStart) / (this.duration / +this.n('speed').value)); this.playing = false; clearTimeout(this.timer); this.n('play').textContent = '▶ Тоглуулах'; this.n('play').setAttribute('aria-pressed', 'false'); }
        scheduleNext() { clearTimeout(this.timer); const remaining = Math.max(30, this.duration / +this.n('speed').value - (performance.now() - this.animationStart)); this.timer = setTimeout(() => { if (!this.active()) {
            this.pause();
            return;
        } if (this.index >= this.events.length - 1) {
            this.pause();
            return;
        } this.index++; this.render(); this.scheduleNext(); }, remaining); }
        toggle() { if (!this.events.length)
            return; if (this.playing) {
            this.pause();
            return;
        } this.follow = false; if (this.index >= this.events.length - 1) {
            this.index = 0;
            this.pausedProgress = 1;
        } this.playing = true; this.n('play').textContent = 'Ⅱ Түр зогсоох'; this.n('play').setAttribute('aria-pressed', 'true'); if (this.pausedProgress >= 1)
            this.render();
        else
            this.animationStart = performance.now() - this.pausedProgress * (this.duration / +this.n('speed').value); this.scheduleNext(); }
        seek(i) { this.pause(); this.follow = false; this.index = Math.max(0, Math.min(this.events.length - 1, i)); this.render(); }
        status(text, error = false) { this.n('status').textContent = text; this.n('status').classList.toggle('nba-error', error); }
        async loadSchedule() { const token = ++this.generation; this.ready = true; this.busy = true; this.pause(); this.gameId = null; this.events = []; this.scheduledGame = null; this.emptyCourt('Loading NBA schedule…', null); this.n('games').replaceChildren(); this.status('Loading NBA schedule…'); try {
            const r = await api({ type: 'schedule', date: this.n('date').value });
            if (token !== this.generation)
                return;
            const games = r.data.games || [];
            this.games = games;
            if (!games.length) {
                this.emptyCourt('No NBA games on this date. Choose Previous day or select another date.', null);
                this.status('No NBA games returned for this date. Choose another date.');
                return;
            }
            for (const g of games) {
                const o = make('option', '', `${g.away.alias || g.away.name} @ ${g.home.alias || g.home.name} · ${g.status}`);
                o.value = g.id;
                this.n('games').append(o);
            }
            const selected = games.find(g => ['inprogress', 'halftime'].includes(g.status)) || games.find(g => ['closed', 'complete'].includes(g.status)) || games[0];
            this.scheduledGame = selected;
            this.n('games').value = selected.id;
            this.gameId = selected.id;
            this.busy = false;
            await this.loadGame(true);
        }
        catch (e) {
            if (token === this.generation) {
                this.emptyCourt(e.message + ' Use Find games to retry.', null);
                this.status(e.message, true);
            }
        }
        finally {
            if (token === this.generation)
                this.busy = false;
            this.lastPoll = Date.now();
        } }
        async loadGame(reset) { const id = this.gameId; if (!id)
            return; const token = ++this.generation; this.busy = true; if (reset) {
            this.events = [];
            this.emptyCourt('Loading official play-by-play…');
            this.status('Loading official play-by-play…');
        } try {
            if (['scheduled', 'created', 'postponed', 'cancelled'].includes(this.scheduledGame?.status)) {
                this.emptyCourt('Game ' + this.scheduledGame.status + '. Recorded plays will appear when available.');
                this.status('No live play-by-play yet. Choose a completed game to view its replay.');
                return;
            }
            const r = await api({ type: 'pbp', game: id });
            if (token !== this.generation || id !== this.gameId)
                return;
            const oldId = this.events[this.index]?.id;
            this.data = r.data;
            applyCourtColors(this.root, this.data);
            this.events = normalize(r.data);
            if (!this.events.length) {
                this.emptyCourt(`Game status: ${r.data.status || 'scheduled'}. Play-by-play is not available yet.`, { ...this.scheduledGame, ...r.data });
                this.status('Waiting for recorded game events.');
                return;
            }
            if (reset) {
                this.follow = this.live;
                this.index = this.live ? this.events.length - 1 : 0;
                this.selected = '';
                for (const v of this.points.values())
                    v.el.remove();
                this.points.clear();
                this.n('court').querySelectorAll('.nba-person').forEach(el => el.remove());
            }
            else
                this.index = this.live && this.follow ? this.events.length - 1 : Math.max(0, this.events.findIndex(e => e.id === oldId));
            this.roster = new Map();
            for (const e of this.events) {
                for (const side of ['home', 'away'])
                    for (const p of e.on_court?.[side]?.players || [])
                        this.roster.set(p.id, { ...p, side });
                for (const s of e.statistics || [])
                    if (s.player && !this.roster.has(s.player.id))
                        this.roster.set(s.player.id, { ...s.player, side: s.team?.id === this.data.home.id ? 'home' : 'away' });
            }
            this.n('player').replaceChildren();
            for (const p of this.roster.values()) {
                media.register(p);
                const o = make('option', '', `${p.full_name} · ${this.data[p.side].alias}`);
                o.value = p.id;
                this.n('player').append(o);
            }
            if (!this.roster.has(this.selected))
                this.selected = this.roster.keys().next().value || '';
            this.n('player').value = this.selected;
            this.n('court').querySelectorAll('.nba-person.unconfirmed').forEach(el => el.remove());
            for (const k of ['play', 'seek', 'player'])
                this.n(k).disabled = false;
            if (this.live)
                this.n('latest').disabled = false;
            this.n('content').hidden = false;
            this.buildTimeline();
            this.renderBoxScore();
            this.render();
            this.status(`${this.data.status.toUpperCase()} · ${this.events.length} recorded events · Retrieved ${new Date(r.fetchedAt).toLocaleTimeString()}${this.live ? ' · Auto-refresh every 30s' : ''}`);
        }
        catch (e) {
            if (token === this.generation) {
                if (!this.events.length)
                    this.emptyCourt(e.message + ' Retry with Refresh or choose another date.');
                this.status(e.message + (this.events.length ? ' Showing last successful data.' : ''), true);
                this.lastPoll = Date.now() + 30000;
            }
        }
        finally {
            if (token === this.generation)
                this.busy = false;
            this.lastPoll = Math.max(this.lastPoll, Date.now());
        } }
        buildTimeline() {
            const list = this.n('timeline');
            list.replaceChildren();
            this.events.forEach((event, index) => {
                const row = make('button', 'nba-event-row');
                row.type = 'button';
                const play = CourtStudio.classify(event);
                const description = make('span', 'timeline-play', play.title);
                const stats = event.statistics || [];
                const action = play.shot || stats.find(s => play.kind === 'foul'
                    ? s.type?.endsWith('foul') : s.type === play.kind);
                const actor = action ? action.player : stats.find(s => s.player)?.player;
                if (actor) {
                    const player = { ...this.roster.get(actor.id), ...actor };
                    const name = player.full_name || [player.first_name, player.last_name].filter(Boolean).join(' ');
                    const number = player.jersey_number;
                    const label = [name, number != null && number !== '' ? '#' + number : ''].filter(Boolean).join(' ');
                    const identity = make('span', 'timeline-player');
                    identity.append(make('span', 'timeline-player-name', label), media.avatar(player));
                    description.append(identity);
                }
                row.append(make('time', '', `${event.periodLabel} ${event.clock || '—'}`), description,
                    make('b', '', `${event.home_points ?? '—'}–${event.away_points ?? '—'}`));
                row.onclick = () => this.seek(index);
                list.append(row);
            });
            this.filterTimeline();
        }
        render() {
            const e = this.events[this.index];
            if (!e)
                return;
            this.animationStart = performance.now();
            this.pausedProgress = this.playing ? 0 : 1;
            this.n('title').textContent = `${this.data.away.market || ''} ${this.data.away.name} at ${this.data.home.market || ''} ${this.data.home.name}`;
            for (const side of ['home', 'away']) {
                media.register(this.data[side], 'team');
                this.n(side).replaceChildren(media.label(this.data[side], 'team', this.data[side].alias));
            }
            this.n('score').textContent = `${e.home_points ?? '—'} : ${e.away_points ?? '—'}`;
            this.n('clock').textContent = `${e.periodLabel} · ${e.clock_decimal || e.clock || '—'}`;
            this.n('description').textContent = 'Эх бүртгэл: ' + (e.description || e.event_type);
            this.n('description').classList.toggle('nba-foul', /foul|stoppage|review/i.test(e.event_type));
            this.n('progress').textContent = `Event ${this.index + 1} / ${this.events.length}`;
            this.n('possession').textContent = e.possession ? 'Possession after play: ' + e.possession.name : 'Possession not supplied';
            this.n('feed-tag').textContent = this.live ? (this.follow ? 'Following latest' : 'Reviewing earlier event') : 'Recorded events';
            this.n('seek').max = this.events.length - 1;
            this.n('seek').value = this.index;
            this.n('prev').disabled = this.index === 0;
            this.n('next').disabled = this.index === this.events.length - 1;
            this.n('timeline').querySelectorAll('button').forEach((b, i) => { b.classList.toggle('current', i === this.index); if (i === this.index)
                b.setAttribute('aria-current', 'step');
            else
                b.removeAttribute('aria-current'); });
            const loc = e.location;
            this.location = loc && Number.isFinite(loc.coord_x) && Number.isFinite(loc.coord_y) && loc.coord_x >= 0 && loc.coord_x <= 1128 && loc.coord_y >= 0 && loc.coord_y <= 600 ? { x: loc.coord_x / 1128 * 100, y: loc.coord_y / 600 * 100 } : null;
            this.n('location').hidden = !this.location;
            if (this.location) {
                this.n('location').style.left = this.location.x + '%';
                this.n('location').style.top = this.location.y + '%';
                this.n('location').title = 'Recorded event location';
            }
            this.actor = (e.statistics || []).find(s => ['fieldgoal', 'freethrow', 'turnover', 'rebound', 'personalfoul', 'offensivefoul', 'steal', 'block', 'assist'].includes(s.type))?.player?.id;
            this.shot = (e.statistics || []).find(s => s.type === 'fieldgoal' || s.type === 'freethrow');
            this.basket = e.attribution?.team_basket;
            const { players: lineup, carried, missing } = courtLineup(this.events, this.index);
            this.n('lineup-note').textContent = `5 home · 5 away${missing ? ' · Unconfirmed slots shown as ?; lineup not supplied' : carried ? ' · Last complete recorded lineups' : ' · Recorded event lineups'}. Marker positions are estimated.`;
            for (const [id, v] of this.points)
                if (!lineup.some(p => p.id === id)) {
                    v.el.remove();
                    this.points.delete(id);
                }
            lineup.forEach((p, i) => { let v = this.points.get(p.id); if (!v) {
                const el = make('button', 'nba-person');
                el.type = 'button';
                el.disabled = !!p.unknown;
                el.classList.toggle('unconfirmed', !!p.unknown);
                el.append(make('span', '', p.unknown ? '?' : p.jersey_number || '•'), make('small', '', p.full_name.split(' ').slice(-1)[0]));
                el.onclick = () => { this.selected = p.id; this.n('player').value = p.id; this.highlight(); this.renderPlayer(); };
                el.setAttribute('aria-label', 'Дагаж үзэх: ' + p.full_name);
                this.n('court').append(el);
                v = { el, current: null };
                this.points.set(p.id, v);
            } v.p = p; v.i = i; v.from = v.current; v.el.classList.toggle('away', p.side === 'away'); });
            this.showMoment(e);
            this.highlight();
            this.renderPlayer();
            this.animate(performance.now());
        }
        highlight() { for (const [id, v] of this.points) {
            v.el.classList.toggle('selected', id === this.selected);
            v.el.setAttribute('aria-pressed', String(id === this.selected));
        } }
        renderBoxScore() {
            this.root.querySelector('.extra-boxscore')?.remove();
            const box=make('section','card extra-boxscore');
            box.append(make('h3','','Box score · Тоглолтын нийт үзүүлэлт'));
            box.append(make('p','secinfo','Үйл явдлын бүртгэлээс тооцсон дүн. Гарааны тавыг эхний бүртгэгдсэн 5 тоглогчоор харуулав.'));
            const first=courtLineup(this.events,Math.min(2,this.events.length-1)).players;
            for(const side of ['home','away']) {
                box.append(make('h3','',this.data[side].market+' '+this.data[side].name));
                const starters=make('div','extra-starters');
                first.filter(p=>p.side===side&&!p.unknown).forEach(p=>{
                    const item=make('div','');item.append(media.avatar(p),make('span','',p.full_name));starters.append(item);
                });box.append(starters);
                const wrap=make('div','api-table-scroll'), table=make('table','standtable'),head=make('thead'),hr=make('tr');
                ['Player','PTS','REB','AST','STL','BLK','TO','PF','FG','3PT','FT'].forEach(k=>{const th=make('th','',k);th.dataset.sourceText='';hr.append(th);});head.append(hr);table.append(head);
                const body=make('tbody');
                [...this.roster.values()].filter(p=>p.side===side).forEach(p=>{
                    const stat=playerStats(this.events,p.id),row=make('tr');
                    [p.full_name,...['PTS','REB','AST','STL','BLK','TO','PF','FG','3PT','FT'].map(k=>stat[k])].forEach(v=>row.append(make('td','',v)));body.append(row);
                });table.append(body);wrap.append(table);box.append(wrap);
            }
            this.n('content').append(box);
        }
        renderPlayer() { const p = this.roster?.get(this.selected); this.n('player-info').replaceChildren(); if (p)
            this.n('player-info').append(media.label(p, 'player', p.full_name), document.createTextNode(' · ' + (this.points.has(p.id) ? 'On court in displayed lineup' : 'Not in displayed lineup')));
        else
            this.n('player-info').textContent = 'No player information'; const stats = this.n('stats'); stats.replaceChildren(); for (const [key, value] of Object.entries(playerStats(this.events.slice(0, this.index + 1), this.selected))) {
            const cell = make('div');
            cell.append(make('small', '', Object.values(CourtStudio.definitions).find(d => d[2] === key)?.[0] || ({ FG: 'Нийт шидэлт', FT: 'Торгууль', '3PT': '3 оноо' }[key] || key)), make('strong', '', String(value)));
            stats.append(cell);
        } const actions = this.n('actions'); actions.replaceChildren(); const history = this.events.slice(0, this.index + 1).map((e, i) => ({ e, i })).filter(v => (v.e.statistics || []).some(s => s.player?.id === this.selected)); for (const { e, i } of history.slice(-8).reverse()) {
            const b = make('button', 'nba-action', `${e.periodLabel} ${e.clock} · ${CourtStudio.classify(e).title}`);
            b.onclick = () => this.seek(i);
            actions.append(b);
        } if (!history.length)
            actions.textContent = 'No statistical actions recorded for this player up to this event.'; window.MatchFocus?.update(this); }
        animate(now) { if (!this.events.length || !this.active())
            return; const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, t = reduced ? 1 : this.playing ? Math.min(1, (now - this.animationStart) / (this.duration / +this.n('speed').value)) : this.pausedProgress, ease = t * t * (3 - 2 * t), right = this.basket === 'right'; let actorPos = null, assistPos = null; const assistId = (this.events[this.index].statistics || []).find(s => s.type === 'assist')?.player?.id; for (const [id, v] of this.points) {
            const j = v.i % 5;
            let tx = [32, 26, 20, 14, 8][j], ty = [50, 20, 80, 35, 65][j];
            if (right)
                tx = 100 - tx;
            if (v.p.side === 'away') {
                tx += right ? -5 : 5;
                ty += 5;
            }
            if (id === this.actor && this.location) {
                tx = this.location.x;
                ty = this.location.y;
            }
            const from = v.from || { x: tx, y: ty }, x = Math.max(3, Math.min(97, from.x + (tx - from.x) * ease)), y = Math.max(7, Math.min(92, from.y + (ty - from.y) * ease));
            v.current = { x, y };
            v.el.style.left = x + '%';
            v.el.style.top = y + '%';
            if (id === this.actor)
                actorPos = { x, y };
            if (id === assistId)
                assistPos = { x, y };
        } const source = actorPos || this.location; this.n('ball').hidden = !source; if (!source) {
            this.trail?.setAttribute('d', '');
            return;
        } let b = { ...source }; const hoop = { x: (right ? 1065 : 63) / 1128 * 100, y: 50 }, kind = this.moment?.kind; let trail = ''; if (this.shot && this.basket) {
            if (assistPos && t < .25) {
                const f = t / .25;
                b = { x: assistPos.x + (source.x - assistPos.x) * f, y: assistPos.y + (source.y - assistPos.y) * f };
                trail = `M${assistPos.x} ${assistPos.y} L${source.x} ${source.y}`;
            }
            else if (t > .3) {
                const f = Math.min(1, (t - .3) / .55);
                b = { x: source.x + (hoop.x - source.x) * f, y: source.y + (hoop.y - source.y) * f - Math.sin(f * Math.PI) * 22 };
                trail = `M${source.x} ${source.y} Q${(source.x + hoop.x) / 2} ${Math.min(source.y, hoop.y) - 33} ${hoop.x} ${hoop.y}`;
                if (t > .85) {
                    const end = (t - .85) / .15;
                    b.x = hoop.x + (this.shot.made ? 0 : (right ? -9 : 9) * end);
                    b.y = hoop.y + (this.shot.made ? 4 : 12) * end;
                }
            }
            else if (this.playing)
                b.y += Math.abs(Math.sin(t * 30)) * 3;
        }
        else if (kind === 'rebound' && this.basket) {
            b = { x: hoop.x + (source.x - hoop.x) * ease, y: hoop.y + (source.y - hoop.y) * ease - Math.sin(t * Math.PI) * 10 };
            trail = `M${hoop.x} ${hoop.y} L${source.x} ${source.y}`;
        }
        else if (['steal', 'turnover'].includes(kind)) {
            const origin = { x: Math.max(5, Math.min(95, source.x + (right ? -15 : 15))), y: source.y - 8 };
            b = { x: origin.x + (source.x - origin.x) * ease, y: origin.y + (source.y - origin.y) * ease };
            trail = `M${origin.x} ${origin.y} L${source.x} ${source.y}`;
        }
        else if (this.playing && !['foul', 'timeout', 'injury', 'review', 'break', 'substitution'].includes(kind))
            b.y += Math.abs(Math.sin(t * 22)) * 3; this.trail?.setAttribute('d', trail); this.n('ball').style.left = b.x + '%'; this.n('ball').style.top = b.y + '%'; }
    }
    const centers = [new Center('replays', false), new Center('live', true)];
    window.CourtsideCenters = centers;
    let initial = centers.find(c => c.wasActive) || centers.find(c => '#' + c.root.id === location.hash);
    if (initial)
        navigate(initial.root.id);
    function hash() { if (['#live', '#replays'].includes(location.hash))
        navigate(location.hash.slice(1)); }
    window.addEventListener('hashchange', hash);
    document.addEventListener('visibilitychange', () => { if (document.hidden)
        centers.forEach(c => c.pause()); });
    function frame(now) { centers.forEach(c => c.animate(now)); requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
})();
