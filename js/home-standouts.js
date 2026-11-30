/* The dashboard and replay use the same scoring rules for the saved game. */
(() => {
    'use strict';
    const calendar = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit'
    });
    const metrics = [
        { key: 'PTS', field: 'points', label: 'оноо', path: 'M9 33 Q32 -13 60 19 L60 34', target: '<path d="M69 4v16m-18 0h17m-15 1 3 9h7l3-9"/>' },
        { key: 'REB', field: 'rebounds', label: 'самбар', path: 'M12 32 Q29 0 47 15 Q35 2 25 27', target: '<path d="M51 4v13H39m-1 0h12m-11 1 3 6h4l3-6M16 28l7 6h6l7-7"/>' },
        { key: 'AST', field: 'assists', label: 'оновчтой дамжуулалт', path: 'M13 29 L38 14 L61 23', target: '<circle cx="10" cy="30" r="5"/><circle cx="63" cy="24" r="5"/>' }
    ];
    const day = value => calendar.format(new Date(value));
    const matchup = game => [game.away.alias || game.away.name, game.home.alias || game.home.name].join(' – ');

    function archiveRows(game) {
        const events = window.NBACenterModel.normalize(game);
        const players = new Map();
        for (const event of events) {
            for (const stat of event.statistics || []) {
                if (!stat.player?.id || players.has(stat.player.id)) continue;
                const team = [game.home, game.away].find(t => t.id === stat.team?.id);
                players.set(stat.player.id, {
                    player: stat.player, team: team?.alias, matchup: matchup(game),
                    stats: window.NBACenterModel.playerStats(events, stat.player.id)
                });
            }
        }
        return [...players.values()];
    }

    // Pick a different player for each skill, breaking ties by points and name.
    function highlights(rows) {
        const used = new Set();
        const picks = [];
        for (const metric of metrics) {
            const best = rows.filter(r => !used.has(r.player.id) && r.stats[metric.key] > 0)
                .sort((a, b) => b.stats[metric.key] - a.stats[metric.key] ||
                    (b.stats.PTS || 0) - (a.stats.PTS || 0) || a.player.full_name.localeCompare(b.player.full_name))[0];
            if (best) {
                used.add(best.player.id);
                picks.push({ ...best, metric });
            }
        }
        return picks;
    }

    function summaryRows(game) {
        return [game.home, game.away].flatMap(team => (team.players || [])
            .filter(p => p.id && p.full_name && p.statistics)
            .map(player => ({
                player, team: team.alias || team.name, matchup: matchup(game),
                stats: Object.fromEntries(metrics.map(m => [m.key, player.statistics[m.field]]))
            })));
    }

    async function loadLive(api) {
        const now = Date.now(), today = day(now);
        const { data } = await api('seasons');
        // Stages can overlap (for example the NBA Cup and regular season).
        const stages = (data.seasons || []).filter(s => s.start_date <= today &&
            s.year >= new Date(now).getUTCFullYear() - 2 && ['PRE', 'REG', 'IST', 'PIT', 'PST'].includes(s.type?.code))
            .sort((a, b) => (b.end_date || today).localeCompare(a.end_date || today));
        const games = new Map();
        let latest = '';
        for (const stage of stages) {
            // The league's end date can be the previous calendar day in Ulaanbaatar.
            if (latest && stage.end_date && day(Date.parse(stage.end_date) + 86400000) < latest) continue;
            const { data: schedule } = await api('season-schedule', { season: String(stage.year), stage: stage.type.code });
            for (const game of schedule.games || []) {
                const time = Date.parse(game.scheduled);
                if (!['complete', 'closed'].includes(game.status) || !(time <= now)) continue;
                const date = day(time);
                if (date > latest) {
                    latest = date;
                    games.clear();
                }
                if (date === latest) games.set(game.id, game);
            }
        }
        const rows = [];
        let covered = 0;
        for (const game of games.values()) {
            try {
                const { data: summary } = await api('summary', { game: game.id });
                const lines = summaryRows(summary);
                if (lines.some(r => metrics.some(m => r.stats[m.key] > 0))) {
                    rows.push(...lines);
                    covered++;
                }
            } catch { /* Keep available box scores when another game is missing. */ }
        }
        return { date: latest, picks: highlights(rows), covered, total: games.size };
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function draw(root, result, archive, unavailable) {
        const header = element('div', 'standout-heading');
        header.append(element('h3', '', 'Онцлох тоглогчид'),
            element('span', 'standout-date', [archive && 'Архив', result.date?.replaceAll('-', '.'), 'УБ'].filter(Boolean).join(' · ')));
        root.replaceChildren(header);
        if (unavailable) root.append(element('p', 'muted-note', 'Шинэ тоглолтын статистик одоогоор алга. Архивын дүнг харуулж байна.'));
        if (result.covered < result.total) root.append(element('p', 'muted-note',
            `Тухайн өдрийн ${result.total} тоглолтоос ${result.covered}-ын статистик бэлэн байна.`));
        const list = element('ul', 'standout-list');
        for (const { player, team, matchup, stats, metric } of result.picks) {
            const row = element('li', 'standout-row');
            row.dataset.skill = metric.key;
            const who = element('div', 'standout-player');
            who.append(element('strong', '', player.full_name), element('small', '', [team, matchup].filter(Boolean).join(' · ')));
            const value = element('div', 'standout-value');
            value.append(element('b', '', stats[metric.key]), element('small', '', metric.label));
            const scene = element('div', 'standout-scene');
            scene.setAttribute('aria-hidden', 'true');
            scene.innerHTML = `<svg viewBox="0 0 76 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
                <path d="${metric.path}" stroke-dasharray="2 4" opacity=".55"/>${metric.target}
                <g class="standout-ball" style="offset-path:path('${metric.path}')"><circle r="4" fill="#ffa952" stroke="#452d26"/>
                <path d="M-3.6 0h7.2M0-3.6q2.6 3.6 0 7.2" stroke="#633a25" stroke-width=".9"/></g></svg>`;
            row.append(window.NBAIdentity.avatar(player), who, value, scene);
            list.append(row);
        }
        root.append(list);
    }

    let archived;
    function render(root, live) {
        const fallback = unavailable => {
            const game = window.COURTSIDE_SNAPSHOT.pbp;
            archived ||= { date: day(game.scheduled), picks: highlights(archiveRows(game)) };
            draw(root, archived, true, unavailable);
        };
        if (!live) return fallback(false);
        root.append(element('h3', '', 'Онцлох тоглогчид'), element('p', 'muted-note', 'Тоглолтын статистикийг уншиж байна…'));
        live.then(result => {
            if (!root.isConnected) return;
            if (result?.picks.length) draw(root, result, false, false);
            else fallback(true);
        });
    }
    window.HomeStandouts = { loadLive, render };
})();
