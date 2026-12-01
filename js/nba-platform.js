(() => {
    'use strict';
    const E = (tag, cls, text) => { const n = document.createElement(tag); if (cls)
        n.className = cls; if (text !== undefined)
        n.textContent = String(text); return n; }, N = (n) => Number.isFinite(n) ? n.toFixed(1) : '—', pct = n => Number.isFinite(n) ? (n * 100).toFixed(1) + '%' : '—';
    const media = window.NBAIdentity;
    function playerLink(p) { media.register({ ...pool.get(p.id), ...p }); const b = button('', () => showProfile(p.id), 'api-link'); b.append(media.label(p, 'player', playerName(p))); return b; }
    function teamLabel(p, text) { media.register({ ...team(p?.id), ...p }, 'team'); return media.label(p, 'team', text || name(p)); }
    const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    let year = NBAData.mode === 'snapshot' ? '2025' : String(new Date().getUTCFullYear() - 1), stage = 'REG', version = 0, teamList = [], standings = null, leaders = null, injuries = null, seasonGames = [], pool = new Map(), teamData = new Map(), completed = 0, failed = 0, profileToken = 0;
    const cache = new Map();
    let queue = Promise.resolve();
    function api(type, extra = {}, seasonal = false) { const params = { type, ...extra, ...(seasonal ? { season: year, stage } : {}) }, key = JSON.stringify(params); if (cache.has(key))
        return cache.get(key); const req = (['profile', 'roster'].includes(type) ? Promise.resolve() : queue).then(async () => { const r = await NBAData.fetch('/api/nba?' + new URLSearchParams(params), { credentials: 'same-origin' }); const b = await r.json(); if (!r.ok)
        throw Error(b.error || 'NBA feed unavailable'); return b; }); if (!['profile', 'roster'].includes(type))
        queue = req.catch(() => { }).then(() => new Promise(r => setTimeout(r, NBAData.mode === 'snapshot' ? 0 : 1050))); cache.set(key, req); req.catch(() => cache.delete(key)); return req; }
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
    if (typeof playing !== 'undefined')
        playing = false;
    const strip = document.querySelector('.topstrip');
    [...strip.children].forEach(n => n.hidden = true);
    strip.append(E('strong', '', 'COURTSIDE IQ · NBA DATA'), E('span', '', 'Official game and season feeds · reconstructed court animation'));
    const guide = document.querySelector('.demo');
    guide.replaceChildren();
    guide.classList.add('api-seasonbar');
    guide.append(E('strong', '', 'NBA DATA EXPLORER'));
    const yearSelect = E('select', 'formcontrol'), stageSelect = E('select', 'formcontrol');
    yearSelect.setAttribute('aria-label', 'Statistics season');
    stageSelect.setAttribute('aria-label', 'Season type');
    for (let y = new Date().getUTCFullYear(); y >= 2018; y--) {
        const o = E('option', '', `${y}–${String(y + 1).slice(-2)}`);
        o.value = y;
        yearSelect.append(o);
    }
    yearSelect.value = year;
    for (const [v, t] of [['REG', 'Regular season'], ['PRE', 'Preseason'], ['PST', 'Playoffs']]) {
        const o = E('option', '', t);
        o.value = v;
        stageSelect.append(o);
    }
    const loading = E('span', 'api-loading', 'Connecting…');
    guide.append(yearSelect, stageSelect, loading);
    const refresh = E('button', 'pillbtn', 'Reload data');
    refresh.onclick = () => { cache.clear(); boot(); };
    guide.append(refresh);
    yearSelect.onchange = stageSelect.onchange = () => { year = yearSelect.value; stage = stageSelect.value; boot(); };
    const footer = document.querySelector('.footer');
    footer.replaceChildren(E('span', '', '© COURTSIDE IQ · Not affiliated with the NBA'), E('span', '', 'Source: Sportradar NBA · Predictions and movement are estimates'));
    const modeLink = E('a', '', NBAData.mode === 'snapshot' ? 'API горим' : 'Жишээ горим');
    modeLink.href = NBAData.mode === 'snapshot' ? '?data=live' : '?data=snapshot';
    footer.append(modeLink);
    const oldSearch = document.getElementById('globalSearch'), search = oldSearch.cloneNode(true);
    oldSearch.replaceWith(search);
    search.placeholder = 'Search NBA players…';
    search.addEventListener('input', () => { state.query = search.value; navigate('players'); renderPlayers(); });
    const notification = document.getElementById('notif');
    notification.title = 'Data refresh information';
    notification.onclick = () => alert('Улирлын мэдээлэл нэг цаг хүртэл хадгалагдана. Шууд тоглолт нээлттэй үед 30 секунд тутам шинэчилнэ. Дээрх сонголтоор улирлаа солиорой.');
    const state = { query: '', team: 'all', position: 'all', leader: 'points', teamA: '', teamB: '', lineups: [[], []], duel: ['', ''], predictPlayer: '', opponent: '', draftTeam: '', draftPlayer: '' };
    function name(t) { return [t?.market, t?.name].filter(Boolean).join(' ') || 'Unknown team'; }
    function label() { return `${year}–${String(+year + 1).slice(-2)} · ${stage}`; }
    function team(id) { return teamList.find(t => t.id === id); }
    function title(id, h, sub) { const root = sections[id]; root.replaceChildren(); const top = E('div', 'sectionhead'); const text = E('div'); text.append(E('span', 'rp-kicker', 'SPORTRADAR NBA · ' + label()), E('h2', 'pagetitle', h), E('p', 'pagelead', sub)); top.append(text); root.append(top); return root; }
    function card(h) { const c = E('div', 'card api-card'); if (h)
        c.append(E('h3', '', h)); return c; }
    function note(root, text) { root.append(E('p', 'secinfo', text)); }
    function button(text, fn, cls = 'pillbtn') { const b = E('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
    function message(root, text) { root.append(E('p', 'api-message', text)); }
    function table(headers, rows) { const wrap = E('div', 'api-table-scroll'), t = E('table', 'standtable'), head = E('thead'), tr = E('tr'); headers.forEach(h => { const th = E('th'); if (h instanceof Node)
        th.append(h);
    else
        th.textContent = h; tr.append(th); }); head.append(tr); const body = E('tbody'); for (const row of rows) {
        const tr = E('tr');
        row.forEach(v => { const td = E('td'); if (v instanceof Node)
            td.append(v);
        else
            td.textContent = v ?? '—'; tr.append(td); });
        body.append(tr);
    } t.append(head, body); wrap.append(t); return wrap; }
    function select(labelText, items, value, change) { const label = E('label', 'api-field', labelText), s = E('select', 'formcontrol'); items.forEach(([id, text]) => { const o = E('option', '', text); o.value = id; s.append(o); }); s.value = value; const preview = E('span', 'api-selection-preview'); function update() { preview.replaceChildren(); const p = media.resolve(s.value); if (p)
        preview.append(media.label(p, p.kind, p.full_name || name(p))); } s.onchange = () => { update(); change(s.value); }; label.append(s, preview); update(); return label; }
    function combine(records) { const total = {}; for (const r of records)
        for (const [k, v] of Object.entries(r.total || {}))
            if (typeof v === 'number' && !k.endsWith('_pct') && !k.includes('ratio'))
                total[k] = (total[k] || 0) + v; const average = {}; if (total.games_played > 0)
        for (const [k, v] of Object.entries(total))
            average[k] = v / total.games_played; for (const key of ['field_goals', 'two_points', 'three_points', 'free_throws'])
        total[key + '_pct'] = total[key + '_att'] > 0 ? total[key + '_made'] / total[key + '_att'] : null; return { total, average }; }
    function mergeStats(data) { teamData.set(data.id, data); media.register(data, 'team'); for (const p of data.players || []) {
        let old = pool.get(p.id);
        if (!old)
            old = { ...p, records: new Map() };
        old.records.set(data.id, { total: p.total, average: p.average });
        Object.assign(old, combine([...old.records.values()]));
        pool.set(p.id, old);
        media.register(old);
    } }
    const metrics = [['points', 'PTS'], ['rebounds', 'REB'], ['assists', 'AST'], ['steals', 'STL'], ['blocks', 'BLK'], ['turnovers', 'TO'], ['personal_fouls', 'PF'], ['three_points_made', '3PM'], ['two_points_made', '2PM'], ['free_throws_made', 'FTM']];
    function statsGrid(p) { const g = E('div', 'api-stat-grid'); for (const [k, l] of metrics) {
        const d = E('div');
        d.append(E('small', '', CourtStudio.statLabel(k) + ' · ' + l), E('strong', '', N(p?.average?.[k])));
        g.append(d);
    } return g; }
    function playerName(p) { return p?.full_name || [p?.first_name, p?.last_name].filter(Boolean).join(' ') || 'Player'; }
    function poolItems() { return [...pool.values()].sort((a, b) => playerName(a).localeCompare(playerName(b))).map(p => [p.id, playerName(p)]); }
    function teamItems() { return teamList.map(t => [t.id, name(t)]); }
    function badges(p) { return [...(p.records?.keys() || [])].map(id => team(id)?.alias || 'NBA').join(' / '); }
    function face(p) { const wrap = E('div', 'api-face', playerName(p).split(' ').map(w => w[0]).slice(0, 2).join('')); if (/^\d+$/.test(String(p.reference || ''))) {
        const img = E('img');
        img.src = `assets/players/${p.reference}.png`;
        img.alt = playerName(p);
        img.loading = 'lazy';
        img.onerror = () => img.remove();
        wrap.append(img);
    } return wrap; }
    function playerCard(p) { const b = E('button', 'api-player'); b.type = 'button'; b.append(face(p), E('h3', '', playerName(p)), E('p', '', `${badges(p)} · ${p.primary_position || p.position || '—'} · #${p.jersey_number || '—'}`)); const clubs = E('div', 'api-mini'); for (const id of p.records?.keys() || []) {
        const t = team(id);
        if (t)
            clubs.append(teamLabel(t, t.alias));
    } b.append(clubs); const row = E('div', 'api-mini'); for (const [k, l] of [['points', 'Оноо'], ['rebounds', 'Самбар'], ['assists', 'Дамж.']])
        row.append(E('span', '', `${N(p.average?.[k])} ${l}`)); b.append(row); b.onclick = () => showProfile(p.id); return b; }
    const detailDialog = E('dialog', 'api-detail-dialog');
    detailDialog.setAttribute('aria-labelledby', 'api-detail-title');
    document.body.append(detailDialog);
    let detailOrigin = null, closeTimer;
    function closeDetail() { if (!detailDialog.open)
        return; profileToken++; detailDialog.classList.add('is-closing'); clearTimeout(closeTimer); closeTimer = setTimeout(() => { detailDialog.close(); detailDialog.classList.remove('is-closing'); document.body.classList.remove('api-detail-open'); if (detailOrigin?.isConnected)
        detailOrigin.focus({ preventScroll: true }); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180); }
    detailDialog.addEventListener('cancel', e => { e.preventDefault(); closeDetail(); });
    detailDialog.addEventListener('click', e => { if (e.target === detailDialog) {
        const r = detailDialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
            closeDetail();
    } });
    function openDetail(title, id) { clearTimeout(closeTimer); detailDialog.classList.remove('is-closing'); if (!detailDialog.open)
        detailOrigin = document.activeElement; const head = E('header', 'api-detail-header'), heading = E('h2', '', title); heading.id = 'api-detail-title'; const close = button('✕', closeDetail, 'api-detail-close'); close.setAttribute('aria-label', 'Close details'); close.autofocus = true; head.append(heading, close); const area = E('div', 'api-detail-body'); area.id = id; area.setAttribute('aria-live', 'polite'); detailDialog.replaceChildren(head, area); if (!detailDialog.open)
        detailDialog.showModal(); document.body.classList.add('api-detail-open'); detailDialog.scrollTop = 0; close.focus({ preventScroll: true }); return area; }
    function renderPlayers() { const root = title('players', 'Player Explorer', 'Season statistics for players who appeared in the selected season. Profiles include current biographical data.'); const tools = E('div', 'api-toolbar'), q = E('input', 'formcontrol'); q.placeholder = 'Search player name'; q.value = state.query; q.setAttribute('aria-label', 'Search player name'); q.oninput = () => { state.query = q.value; draw(); }; tools.append(q, select('Season team', [['all', 'All teams'], ...teamItems()], state.team, v => { state.team = v; draw(); }), select('Position', [['all', 'All positions'], ['G', 'Guard'], ['F', 'Forward'], ['C', 'Center']], state.position, v => { state.position = v; draw(); })); root.append(tools); const count = E('p', 'secinfo'), grid = E('div', 'api-player-grid'); root.append(count, grid); function draw() { grid.replaceChildren(); const ps = [...pool.values()].filter(p => playerName(p).toLowerCase().includes(state.query.toLowerCase()) && (state.team === 'all' || p.records.has(state.team)) && (state.position === 'all' || p.position?.includes(state.position))).sort((a, b) => (b.average?.points || 0) - (a.average?.points || 0)); count.textContent = `${ps.length} matching players · ${completed}/${teamList.length} team feeds loaded${failed ? ' · ' + failed + ' unavailable' : ''}`; ps.forEach(p => grid.append(playerCard(p))); if (!ps.length)
        message(grid, completed < teamList.length ? 'Players will appear as team feeds load.' : 'No matching player data.'); } draw(); }
    async function showProfile(id) { if (window.Auth && !Auth.guard("players")) return; const area = openDetail(playerName(pool.get(id)) === 'Player' ? 'Player profile' : playerName(pool.get(id)), 'api-profile'), token = ++profileToken; area.replaceChildren(E('p', 'api-message', 'Loading player profile…')); try {
        const r = await api('profile', { player: id });
        if (token !== profileToken || !area.isConnected)
            return;
        const p = r.data;
        media.register(p);
        document.getElementById('api-detail-title').textContent = playerName(p);
        area.replaceChildren();
        const hero = card(playerName(p));
        hero.classList.add('api-profile-hero');
        hero.prepend(face(p));
        if (p.team)
            hero.append(teamLabel(p.team));
        const age = p.birthdate ? Math.floor((Date.now() - Date.parse(p.birthdate)) / 31557600000) : null;
        note(hero, `${name(p.team)} · ${p.primary_position || p.position || '—'} · Age ${age ?? '—'} · ${p.height ? Math.round(p.height * 2.54) + ' см' : 'Height unavailable'} · ${p.weight ? Math.round(p.weight * .453592) + ' кг' : 'Weight unavailable'}`);
        note(hero, `Draft: ${p.draft?.year || 'Not supplied'} · Round ${p.draft?.round || '—'}, pick ${p.draft?.pick || '—'} · Rookie year ${p.rookie_year || '—'}`);
        note(hero, `Current roster status: ${p.status || 'Unavailable'} · Profile updated ${p.updated ? new Date(p.updated).toLocaleDateString() : 'not supplied'}`);
        area.append(hero);
        const season = p.seasons?.find(s => String(s.year) === year && s.type === stage), st = combine(season?.teams || []);
        const statcard = card('Season averages · ' + label());
        statcard.append(statsGrid(st));
        statcard.append(table(['FG%', '2PT%', '3PT%', 'FT%', 'Games'], [[pct(st.total.field_goals_pct), pct(st.total.two_points_pct), pct(st.total.three_points_pct), pct(st.total.free_throws_pct), st.total.games_played ?? '—']]));
        area.append(statcard);
        const injury = card('Current injury report');
        const entry = injuries?.teams?.flatMap(t => t.players || []).find(x => x.id === id);
        if (entry?.injuries?.length)
            entry.injuries.forEach(i => note(injury, `${i.status || ''} · ${i.desc || ''} · ${i.comment || ''} · Updated ${i.update_date || 'not supplied'}`));
        else
            note(injury, injuries ? 'No injury entry returned. This is not a guarantee of availability.' : 'Injury feed unavailable.');
        injury.classList.add('injury-summary');
        note(injury, 'Төлөвийг ойлгох нь: Out — тоглохгүй; Doubtful — тоглох магадлал бага; Questionable — оролцох эсэх тодорхойгүй; Day To Day — өдөр бүр үнэлнэ. Эцсийн шийдвэр шинэчлэгдэж болно.');
        area.append(injury);
        const career = (p.careerSeasons ?? p.seasons ?? [])
            .filter(s => s.type === 'REG' && s.teams?.length)
            .map(s => ({ year: Number(s.year), teams: s.teams, stat: combine(s.teams) }))
            .sort((a, b) => b.year - a.year);
        const history = card('Career by season');
        const seasonName = y => y + '–' + String(y + 1).slice(-2);
        if (career.length) {
            const rows = career.map(s => {
                const clubs = E('span', 'nba-match-identities');
                for (const t of s.teams) {
                    const games = s.teams.length > 1 && Number.isFinite(t.total?.games_played)
                        ? ' · ' + t.total.games_played + ' тоглолт' : '';
                    clubs.append(teamLabel(t, (t.alias || t.name) + games));
                }
                const { total, average } = s.stat;
                return [seasonName(s.year), clubs, total.games_played ?? '—', N(average.points), N(average.rebounds), N(average.assists)];
            });
            history.append(table(['Улирал', 'Баг', 'Тоглолт', 'PTS', 'REB', 'AST'], rows));
            note(history, 'Үндсэн улирал · Оноо, самбар, дамжуулалт нь нэг тоглолтын дундаж.');
        } else {
            note(history, p.careerSeasons ? '2025–26 оны улирал дуустал NBA-ийн үндсэн улиралд тоглоогүй.' : 'Үндсэн улирлын замналын мэдээлэл ирээгүй байна.');
        }
        if (p.careerSeasons?.length) {
            const source = E('a', '', 'Basketball Reference · Улирал бүрийн статистик');
            source.href = 'https://www.kaggle.com/datasets/sumitrodatta/nba-aba-baa-stats';
            const credit = E('p', 'secinfo');
            credit.append(source);
            history.append(credit);
        }
        const qualifying = career.filter(s => s.stat.total.games_played >= 20).sort((a, b) => b.stat.average.points - a.stat.average.points);
        if (qualifying.length) {
            const peak = E('div', 'achievement-tile');
            peak.append(E('span', 'eyebrow', 'ӨӨРИЙН АМЖИЛТ'), E('strong', '', qualifying[0].year + ' · ' + N(qualifying[0].stat.average.points) + ' оноо / тоглолт'), E('p', '', '20-иос доошгүй тоглолттой улирлуудаас хамгийн өндөр онооны дундаж. Аваргын цол эсвэл шагналын жагсаалт биш.'));
            history.prepend(peak);
        }
        if (qualifying.length)
            note(history, `Highest / lowest scoring seasons (at least 20 games): ${qualifying[0].year} · ${N(qualifying[0].stat.average.points)} PPG / ${qualifying.at(-1).year} · ${N(qualifying.at(-1).stat.average.points)} PPG. This measures scoring only.`);
        area.append(history);
        const extra = card('Contracts, achievements & media');
        note(extra, p.salary ? `Salary field reported by API: $${Number(p.salary).toLocaleString()}. The feed does not specify its contract term here.` : 'Salary not supplied by this profile.');
        note(extra, 'Historical contract terms, awards, shot-zone tracking and highlight videos are not supplied by these connected feeds.');
        area.append(extra);
    }
    catch (e) {
        if (token === profileToken && area.isConnected)
            area.replaceChildren(E('p', 'api-message', e.message));
    } }
    function standingTeams() { return (standings?.conferences || []).flatMap(c => (c.divisions || []).flatMap(d => (d.teams || []).map(t => ({ ...t, conference: c.name })))); }
    function renderStandings() {
        const root = title('standings', 'Лигийн хүснэгт', 'Сонгосон улирлын багуудын байр, хожил, хожигдлыг бүсээр нь харуулна.');
        const conferences = standings?.conferences || [];
        if (!conferences.length) {
            message(root, 'Сонгосон улирлын хүснэгт ачаалж байна эсвэл мэдээлэл алга.');
            return;
        }
        const grid = E('div', 'api-two league-standings');
        const conferenceRank = team => team.rank?.conference ?? team.calc_rank?.conf_rank;
        for (const conference of conferences) {
            const conferenceName = { EASTERN: 'Зүүн бүс', WESTERN: 'Баруун бүс' }[conference.alias] || conference.name;
            const box = card(conferenceName);
            const teams = (conference.divisions || []).flatMap(division => division.teams || []);
            teams.sort((a, b) => (conferenceRank(a) ?? Infinity) - (conferenceRank(b) ?? Infinity)
                || (b.win_pct ?? 0) - (a.win_pct ?? 0));
            const rows = teams.map(team => {
                const streak = team.streak;
                const streakLabel = { win: 'хожил', loss: 'хожигдол' }[streak?.kind];
                return [
                    conferenceRank(team) ?? '—', teamLabel(team), team.wins, team.losses, pct(team.win_pct),
                    streakLabel ? `${streak.length} ${streakLabel}` : '—'
                ];
            });
            if (rows.length) {
                const standingsTable = table(['Байр', 'Баг', 'Хожил', 'Хожигдол', 'Хожлын хувь', 'Дараалал'], rows);
                standingsTable.querySelector('table').setAttribute('aria-label', conferenceName);
                box.append(standingsTable);
            } else {
                note(box, 'Энэ бүсийн багийн мэдээлэл алга.');
            }
            grid.append(box);
        }
        root.append(grid);
    }
    function renderTeams() { const root = title('teams', 'Team Analytics', 'Team season averages, current rosters and recorded recent results.'); const grid = E('div', 'api-team-grid'), rows = standingTeams(); for (const t of teamList) {
        const box = card(name(t));
        box.prepend(media.avatar(t, 'team', true));
        const r = rows.find(s => s.id === t.id), d = teamData.get(t.id);
        note(box, `${t.alias} · ${r ? `${r.wins} хожил · ${r.losses} хожигдол` : 'Бүртгэл алга'}`);
        note(box, `Авдаг: ${N(d?.own_record?.average?.points)} · Алддаг: ${N(d?.opponents?.average?.points)} оноо / тоглолт`);
        box.classList.add('api-team-select');
        box.tabIndex = 0;
        box.setAttribute('role', 'button');
        box.setAttribute('aria-label', 'View ' + name(t));
        box.onclick = () => showTeam(t.id);
        box.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            showTeam(t.id);
        } };
        box.append(E('span', 'api-link', 'View team →'));
        grid.append(box);
    } root.append(grid); const comparison = card('Compare teams'); state.teamA ||= teamList[0]?.id; state.teamB ||= teamList[1]?.id; comparison.append(select('Team A', teamItems(), state.teamA, v => { state.teamA = v; renderTeams(); }), select('Team B', teamItems(), state.teamB, v => { state.teamB = v; renderTeams(); })); const a = teamData.get(state.teamA), b = teamData.get(state.teamB); comparison.append(CourtStudio.compare(a?.own_record?.average, b?.own_record?.average, name(team(state.teamA)), name(team(state.teamB)))); root.prepend(comparison); }
    async function showTeam(id) { if (window.Auth && !Auth.guard("teams")) return; const area = openDetail(name(team(id)), 'api-team-detail'), token = ++profileToken; area.replaceChildren(E('p', 'api-message', 'Loading current team profile…')); try {
        const { data } = await api('roster', { team: id });
        if (token !== profileToken || !area.isConnected)
            return;
        area.replaceChildren();
        media.register(data, 'team');
        const box = card(name(data));
        const record = standingTeams().find(t => t.id === id);
        if (record) {
            const achievement = E('div', 'achievement-tile');
            achievement.append(E('strong', '', `${record.wins ?? '—'} хожил · ${record.losses ?? '—'} хожигдол`), E('p', '', `${label()} · Хожлын хувь ${pct(record.win_pct)}. ${record.rank?.conference ? 'Бүсдээ ' + record.rank.conference + '-р байр.' : ''}`));
            box.append(achievement);
        }
        box.prepend(media.avatar(data, 'team', true));
        if(data.archiveSubset) note(box,'Архивын статистикт байгаа тоглогчдын хэсэгчилсэн жагсаалт — одоогийн бүрэн бүрэлдэхүүн биш.');
        note(box, `Current roster · Venue: ${data.venue?.name || 'Unavailable'} · Coaches: ${(data.coaches || []).map(c => c.full_name || [c.first_name, c.last_name].join(' ')).join(', ') || 'Unavailable'}`);
        box.append(table(['Player', 'Position', '#', 'Status'], (data.players || []).map(p => [playerLink(p), p.primary_position || p.position, p.jersey_number, p.status])));
        area.append(box);
        const recent = seasonGames.filter(g => ['closed', 'complete'].includes(g.status) && (g.home.id === id || g.away.id === id)).sort((a, b) => Date.parse(b.scheduled) - Date.parse(a.scheduled)).slice(0, 5);
        const games = card('Last five completed games · ' + label());
        if (recent.length)
            games.append(table(['Date', 'Match', 'Score'], recent.map(g => [new Date(g.scheduled).toLocaleDateString(), (() => { const n = E('span', 'nba-match-identities'); n.append(teamLabel(g.away, g.away.alias || g.away.name), ' @ ', teamLabel(g.home, g.home.alias || g.home.name)); return n; })(), `${g.away_points ?? '—'} – ${g.home_points ?? '—'}`])));
        else
            note(games, 'No completed games returned for the selected season.');
        area.append(games);
    }
    catch (e) {
        if (token === profileToken && area.isConnected)
            area.replaceChildren(E('p', 'api-message', e.message));
    } }
    let liveStandouts;
    function renderDashboard() { if(window.IQExtra) {
        if (NBAData.mode === 'live') liveStandouts ||= window.HomeStandouts.loadLive(api).catch(() => null);
        window.IQExtra.home(sections.dashboard, liveStandouts);
        return;
    } const root = title('dashboard', 'Know the game. Follow the numbers.', 'Official NBA feeds · choose the season above · current schedules and injuries shown separately.'); root.append(CourtStudio.hero(), CourtStudio.journey()); const grid = E('div', 'api-two'); const leaderCard = card('League top 10'); leaderCard.append(select('Per-game category', [['points', 'Points'], ['rebounds', 'Rebounds'], ['assists', 'Assists'], ['steals', 'Steals'], ['blocks', 'Blocks'], ['three_points_made', '3-pointers made']], state.leader, v => { state.leader = v; renderDashboard(); })); const cat = leaders?.categories?.find(c => c.name === state.leader && c.type === 'average'); if (cat?.ranks?.length)
        leaderCard.append(table(['Rank', 'Player', 'Average'], cat.ranks.slice(0, 10).map(r => [r.rank, playerLink(r.player), N(r.score)])));
    else
        note(leaderCard, 'No qualified leaders returned for this season/category.'); grid.append(leaderCard); const spot = card("Today's Player"); const candidates = [...pool.values()].filter(p => p.total?.games_played >= 20 && p.average?.points >= 3 && p.average?.points <= 15).sort((a, b) => a.id.localeCompare(b.id)); if (completed === teamList.length && candidates.length) {
        let h = 0;
        for (const c of day())
            h = (h * 31 + c.charCodeAt(0)) >>> 0;
        const p = candidates[h % candidates.length];
        spot.append(playerCard(p));
        note(spot, `${day()} · Daily selection in Ulaanbaatar time. Discovery pool: 3–15 PPG and at least 20 games; this is a statistical proxy for less prominent players.`);
    }
    else
        note(spot, completed === teamList.length ? 'No eligible players in this season.' : 'Selecting after the league player pool finishes loading…'); grid.append(spot); root.append(grid); const sched = card('Upcoming games'); sched.id = 'api-upcoming'; root.append(sched); renderUpcoming(); }
    const injuryStatuses = new Map([
        ['out', 'Тоглохгүй'],
        ['out for season', 'Улирал дуустал тоглохгүй'],
        ['day to day', 'Өдөр бүр үнэлнэ'],
        ['doubtful', 'Тоглох магадлал бага'],
        ['questionable', 'Тоглох эсэх тодорхойгүй'],
        ['probable', 'Тоглох магадлал өндөр']
    ]);
    const injuryCard = card();
    injuryCard.classList.add('injury-report');
    const injurySearch = E('input', 'formcontrol');
    injurySearch.type = 'search';
    injurySearch.placeholder = 'Тоглогч эсвэл баг хайх';
    injurySearch.setAttribute('aria-label', injurySearch.placeholder);
    injurySearch.addEventListener('input', renderInjuryReport);
    const injuryMessage = E('p', 'api-message');
    injuryMessage.setAttribute('role', 'status');
    const injuryResults = E('div');
    injuryCard.append(
        E('h1', 'pagetitle', 'Талбайн гаднах мэдээ'),
        E('p', 'secinfo', NBAData.mode === 'snapshot'
            ? 'Гэмтэл, тоглох боломжийн төлөв · Архивын тайлан'
            : 'Гэмтэл, тоглох боломжийн төлөв · Sportradar NBA'),
        injurySearch, injuryMessage, injuryResults
    );
    document.getElementById('injuries').append(injuryCard);

    function renderInjuryReport() {
        injuryResults.replaceChildren();
        injurySearch.disabled = !injuries;
        if (!injuries) {
            injuryMessage.textContent = injuries === null
                ? 'Гэмтлийн тайланг ачаалж чадсангүй.'
                : 'Гэмтлийн тайланг ачаалж байна…';
            return;
        }
        const query = injurySearch.value.trim().toLowerCase();
        const reports = (injuries.teams || []).flatMap(team => (team.players || []).flatMap(player =>
            (player.injuries || []).map(report => ({ team, player, report }))
        ));
        const matching = reports.filter(({ team, player }) =>
            [playerName(player), name(team), team.alias].join(' ').toLowerCase().includes(query)
        ).sort((a, b) => (b.report.update_date || '').localeCompare(a.report.update_date || ''));
        injuryMessage.textContent = matching.length ? '' : reports.length
            ? 'Хайлтад тохирох мэдээ олдсонгүй.'
            : 'Тайланд бүртгэгдсэн мэдээ алга.';
        if (!matching.length)
            return;
        const rows = matching.map(({ team, player, report }) => {
            const status = report.status?.trim();
            return [
                media.label(player, 'player', playerName(player)),
                teamLabel(team, team.alias),
                injuryStatuses.get(status?.toLowerCase().replaceAll('-', ' ')) || status || '—',
                report.desc || '—',
                report.update_date?.slice(0, 10) || '—'
            ];
        });
        const reportTable = table(['Тоглогч', 'Баг', 'Төлөв', 'Шалтгаан', 'Мэдээлсэн огноо'], rows);
        reportTable.querySelector('table').setAttribute('aria-label', 'Гэмтэл ба тоглох боломжийн тайлан');
        injuryResults.append(reportTable);
    }

    async function loadInjuryReport(generation) {
        const result = await api('injuries').catch(() => null);
        if (generation !== version)
            return;
        injuries = result?.data ?? null;
        renderInjuryReport();
    }
    let upcoming = [], scheduleError = 'Loading upcoming games…';
    function renderUpcoming() { const box = document.getElementById('api-upcoming'); if (!box)
        return; box.replaceChildren(E('h3', '', 'Upcoming games · next 7 days')); if (upcoming.length)
        box.append(table(['Tip-off · local time', 'Away', 'Home', 'Status'], upcoming.map(g => [new Date(g.scheduled).toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar' }), teamLabel(g.away, g.away.alias || g.away.name), teamLabel(g.home, g.home.alias || g.home.name), g.status])));
    else
        note(box, scheduleError); }
    async function loadUpcoming() { try {
        const now = new Date(), scheduleYear = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
        const { data } = await api('season-schedule', { season: String(scheduleYear), stage: 'REG' });
        upcoming = (data.games || []).filter(g => Date.parse(g.scheduled) >= Date.now() && Date.parse(g.scheduled) < Date.now() + 7 * 86400000).sort((a, b) => Date.parse(a.scheduled) - Date.parse(b.scheduled));
        scheduleError = 'No upcoming regular-season games returned for the next seven days.';
    }
    catch (e) {
        scheduleError = e.message;
    } renderUpcoming(); }
    function rating(p) { const a = p?.average; if (!a || !Number.isFinite(a.points))
        return null; return a.points + 1.2 * (a.rebounds || 0) + 1.5 * (a.assists || 0) + 2 * (a.steals || 0) + 2 * (a.blocks || 0) - (a.turnovers || 0); }
    function comparison(root, as, bs, duel = false) { if (!as.length || !bs.length)
        return; const summary = card(duel ? '1v1 comparison estimate' : '5v5 comparison estimate'); const sides = E('div', 'api-two'); for (const [title, ps] of [['Side A', as], ['Side B', bs]]) {
        const group = E('div');
        group.append(E('h3', '', title));
        for (const p of ps) {
            if (duel)
                group.append(face(p));
            group.append(playerLink(p), E('br'));
        }
        sides.append(group);
    } summary.append(sides); const sum = ps => Object.fromEntries(metrics.map(([k]) => [k, ps.every(p => Number.isFinite(p.average?.[k])) ? ps.reduce((n, p) => n + p.average[k], 0) : null])); summary.append(CourtStudio.compare(sum(as), sum(bs), duel ? playerName(as[0]) : 'А тал', duel ? playerName(bs[0]) : 'Б тал')); note(summary, duel ? 'Эдгээр нь 5 × 5 тоглолтын улирлын дундаж. Жинхэнэ 1 × 1 тоглолтын ялагчийг тогтоохгүй.' : 'Таван тоглогчийн хувийн дунджийн нийлбэр. Хамт тоглосон бүрэлдэхүүний бодит үзүүлэлт биш.'); root.append(summary); }
    function renderDuel() { const root = title('duel', '1v1 Player Comparison', 'Compare real season statistics with a transparent, experimental matchup index.'); const items = poolItems(); if (items.length < 2) {
        message(root, 'Waiting for at least two players with season data.');
        return;
    } if (!pool.has(state.duel[0]))
        state.duel[0] = items[0][0]; if (!pool.has(state.duel[1]) || state.duel[0] === state.duel[1])
        state.duel[1] = items.find(p => p[0] !== state.duel[0])[0]; const c = card('Select two players'); state.duel.forEach((id, i) => c.append(select(i ? 'Side B' : 'Side A', items, id, v => { if (state.duel[1 - i] === v) {
        alert('Өөр өөр хоёр тоглогч сонгоно уу.');
        renderDuel();
        return;
    } state.duel[i] = v; renderDuel(); }))); root.append(c); comparison(root, [pool.get(state.duel[0])], [pool.get(state.duel[1])], true); root.append(button('◈ Matchup Lab руу →', () => { window.IQPlayground?.setDuel(state.duel); navigate('lab'); }, 'btn')); }
    function renderLineup() { const root = title('compare', 'Build your 5v5 matchup.', 'Choose five distinct players per side from the selected-season player pool.'); const items = poolItems(); const c = card('Add a player'); state.draftTeam ||= 'all'; c.append(select('Season team', [['all', 'All teams'], ...teamItems()], state.draftTeam, v => { state.draftTeam = v; state.draftPlayer = ''; renderLineup(); })); const used = state.lineups.flat(), available = items.filter(([id]) => !used.includes(id) && (state.draftTeam === 'all' || pool.get(id).records.has(state.draftTeam))); if (!available.some(p => p[0] === state.draftPlayer))
        state.draftPlayer = available[0]?.[0] || ''; c.append(select('Player', available, state.draftPlayer, v => state.draftPlayer = v)); for (let side = 0; side < 2; side++) {
        const b = button('Add to ' + (side ? 'B' : 'A'), () => { if (state.draftPlayer && !state.lineups.flat().includes(state.draftPlayer) && state.lineups[side].length < 5) {
            state.lineups[side].push(state.draftPlayer);
            state.draftPlayer = '';
            renderLineup();
        } });
        b.disabled = !state.draftPlayer || state.lineups[side].length >= 5;
        c.append(b);
    } root.append(c); const grid = E('div', 'api-two'); for (let i = 0; i < 2; i++) {
        const box = card(`Side ${i ? 'B' : 'A'} · ${state.lineups[i].length}/5`);
        for (const id of state.lineups[i]) {
            const row = E('div', 'api-roster-row');
            row.append(media.label(pool.get(id), 'player', playerName(pool.get(id))), button('Remove', () => { state.lineups[i] = state.lineups[i].filter(x => x !== id); renderLineup(); }));
            box.append(row);
        }
        grid.append(box);
    } root.append(grid); if (state.lineups.every(l => l.length === 5))
        { comparison(root, state.lineups[0].map(id => pool.get(id)), state.lineups[1].map(id => pool.get(id))); root.append(button('◈ Open lineup in Matchup Lab →', () => { window.IQPlayground?.importLineups(state.lineups); navigate('lab'); }, 'btn')); }
    else
        message(root, 'Select five players on each side to compare.'); }
    function renderPredict() { if(window.IQExtra?.gate(sections.predict)) return; const root = title('predict', 'Player Projections', 'A transparent baseline from actual season averages, adjusted for opponent points allowed.'); const items = poolItems(); if (!items.length) {
        message(root, 'Player season data is loading.');
        return;
    } if (!pool.has(state.predictPlayer))
        state.predictPlayer = items[0][0]; state.opponent ||= teamList[0]?.id; const c = card('Choose a matchup'); c.append(select('Player', items, state.predictPlayer, v => { state.predictPlayer = v; renderPredict(); }), select('Opponent', teamItems(), state.opponent, v => { state.opponent = v; renderPredict(); })); root.append(c); const p = pool.get(state.predictPlayer), opp = teamData.get(state.opponent), league = standingTeams().filter(t => Number.isFinite(t.points_against)), mean = league.length ? league.reduce((s, t) => s + t.points_against, 0) / league.length : null, allowed = opp?.opponents?.average?.points, factor = mean && allowed ? Math.max(.85, Math.min(1.15, allowed / mean)) : null; const box = card('Estimated per-game output'); if (factor === null) {
        note(box, 'Opponent or league data is unavailable. Projection cannot be calculated.');
    }
    else {
        const rows = metrics.map(([k, l]) => [l, N(p.average?.[k]), N(Number.isFinite(p.average?.[k]) ? p.average[k] * (new Set(['points', 'three_points_made', 'two_points_made', 'free_throws_made']).has(k) ? factor : 1) : null)]);
        box.append(table(['Statistic', 'Season average', 'Estimate'], rows));
        note(box, `Scoring multiplier: opponent points allowed (${N(allowed)}) ÷ mean team points allowed (${N(mean)}), limited to 0.85–1.15. Shooting makes use the same multiplier; other statistics retain the season average. Not trained or validated; no injury or lineup adjustment.`);
        note(box, `Sample: ${p.total?.games_played ?? '—'} games · ${label()}. This is an exploratory estimate, not an official prediction.`);
    } root.append(box); }
    // Read-only integration bridge for the extension. No independent fake player database.
    window.CourtsideBridge = {
        players: () => [...pool.values()].map(p => ({ reference:p.reference, id: p.id, name: playerName(p), position: p.primary_position || p.position || '', average: { ...(p.average || {}) }, games: p.total?.games_played || 0, team: badges(p) })),
        teams: () => teamList.map(t => ({ id:t.id, name:name(t), alias:t.alias })),
        schedule: () => seasonGames.map(g => ({ id:g.id, date:g.scheduled, status:g.status, home:{id:g.home?.id,name:name(g.home),points:g.home_points ?? g.home?.points}, away:{id:g.away?.id,name:name(g.away),points:g.away_points ?? g.away?.points} })),
        lineup: () => state.lineups.map(l => [...l]),
        setLineup: sides => { if (!Array.isArray(sides) || sides.length !== 2) return; const ids = new Set(pool.keys()); const picked = new Set(); state.lineups = sides.map(side => (Array.isArray(side) ? side : []).filter(id => { if (!ids.has(id) || picked.has(id) || picked.size >= 10) return false; picked.add(id); return true; }).slice(0,5)); renderLineup(); },
        setDuel: ids => { if (Array.isArray(ids) && ids.length === 2 && ids.every(id => pool.has(id)) && ids[0] !== ids[1]) { state.duel = ids; renderDuel(); } },
        setPredictPlayer: id => { if (pool.has(id)) { state.predictPlayer = id; renderPredict(); } },
        season: () => label(),
        isSnapshot: () => NBAData.mode === 'snapshot'
    };
    window.dispatchEvent(new Event('courtside-data'));
    const renderers = { dashboard: renderDashboard, players: renderPlayers, teams: renderTeams, standings: renderStandings, compare: renderLineup, duel: renderDuel, predict: renderPredict };
    function renderAll() { for (const fn of Object.values(renderers))
        fn(); }
    function progress() { loading.textContent = `${label()} · ${completed}/${teamList.length} team feeds · ${pool.size} players${failed ? ' · ' + (completed-failed) + ' complete team statistics feeds' : ''}`; }
    async function boot() {
        const gen = ++version;
        liveStandouts = null;
        pool = new Map();
        teamData = new Map();
        completed = 0;
        failed = 0;
        standings = null;
        leaders = null;
        injuries = undefined;
        renderInjuryReport();
        seasonGames = [];
        state.lineups = [[], []];
        window.dispatchEvent(new Event('courtside-data'));
        profileToken++;
        closeDetail();
        renderAll();
        loading.textContent = 'Loading NBA data…';
        try {
            const r = await api('hierarchy');
            if (gen !== version)
                return;
            teamList = (r.data.conferences || []).flatMap(c => (c.divisions || []).flatMap(d => d.teams || [])).filter(t => t.alias).sort((a, b) => name(a).localeCompare(name(b)));
            teamList.forEach(t => media.register(t, 'team'));
            renderAll();
        }
        catch (e) {
            if (gen === version) {
                loading.textContent = e.message;
                loadInjuryReport(gen);
            }
            return;
        }
        const jobs = [['standings', d => standings = d], ['leaders', d => leaders = d], ['season-schedule', d => seasonGames = d.games || []]];
        for (const [k, assign] of jobs) {
            try {
                const r = await api(k, {}, true);
                if (gen !== version)
                    return;
                assign(r.data);
            }
            catch { }
            if (gen !== version)
                return;
            renderAll();
        }
        loadInjuryReport(gen);
        loadUpcoming();
        for (const t of teamList) {
            if (gen !== version)
                return;
            try {
                const r = await api('team-stats', { team: t.id }, true);
                if (gen !== version)
                    return;
                mergeStats(r.data);
            }
            catch {
                failed++;
            }
            completed++;
            progress();
            if (completed === 1 || completed % 5 === 0 || completed === teamList.length) {
                const active = Object.entries(sections).find(([, r]) => r.classList.contains('active'))?.[0];
                if (active === 'players' && !document.getElementById('api-profile')?.children.length)
                    renderPlayers();
                else if (active && active !== 'players' && !(active === 'teams' && document.getElementById('api-team-detail')?.children.length))
                    renderers[active]();
            }
        }
        if(gen === version && leaders) {
            for(const category of leaders.categories || []) for(const r of category.ranks || []) {
                if(!r.player?.id || pool.has(r.player.id) || !r.average || !r.total) continue;
                const p={...r.player,total:r.total,average:r.average,records:new Map((r.teams||[]).map(t=>[t.id,{total:r.total,average:r.average}]))};
                pool.set(p.id,p);media.register(p);
            }
        }
        if (gen === version) {
            window.dispatchEvent(new Event('courtside-data'));
            progress();
            for (const [id, fn] of Object.entries(renderers))
                if (id !== 'players' || !document.getElementById('api-profile')?.children.length)
                    fn();
        }
    }
    for (const [id, root] of Object.entries(sections))
        new MutationObserver(() => { if (root.classList.contains('active'))
            renderers[id](); }).observe(root, { attributes: true, attributeFilter: ['class'] });
    window.NBAPlatformModel = { combine, rating };
    boot();
    const initialRoute = location.hash.slice(1);
    navigate(document.getElementById(initialRoute)?.classList.contains('view') ? initialRoute : 'dashboard');
})();
