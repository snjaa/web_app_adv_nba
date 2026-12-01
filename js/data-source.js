/* Data access is separate from UI components. No API key belongs in this file. */
(() => {
    'use strict';
    const mode = new URLSearchParams(location.search).get('data') === 'live' ? 'live' : 'snapshot';
    const load = () => Promise.resolve(window.COURTSIDE_SNAPSHOT);
    function archivedCareer(reference) {
        const rows = window.COURTSIDE_CAREERS?.[reference];
        if (!rows) return undefined;
        const seasons = new Map();
        for (const [year, alias, games_played, points, rebounds, assists] of rows) {
            if (!seasons.has(year)) seasons.set(year, { year, type: 'REG', teams: [] });
            const club = window.IQExtra?.teams.find(t => t.alias === alias);
            seasons.get(year).teams.push({
                id: club?.id, reference: club?.reference, alias,
                total: { games_played, points, rebounds, assists }
            });
        }
        return [...seasons.values()];
    }
    const result = (data, status = 200) => new Response(JSON.stringify(status === 200
        ? { data, fetchedAt: '2026-11-02T00:00:00Z', source: 'Saved NBA response — offline snapshot' }
        : { error: data }), { status, headers: { 'Content-Type': 'application/json' } });
    async function request(url, options) {
        if (mode === 'live')
            return fetch(url, options);
        const p = new URL(url, 'http://localhost').searchParams;
        const type = p.get('type');
        const d = await load();
        const missing = () => result('Жишээ багцад энэ мэдээлэл байхгүй. Бодит API горимд шилжүүлж үзнэ үү.', 404);
        if (p.has('season') && (p.get('season') !== '2025' || p.get('stage') !== 'REG'))
            return missing();
        if (type === 'team-stats')
            return p.get('team') === d.stats.id ? result(d.stats) : missing();
        if (type === 'roster') {
            if(p.get('team') === d.roster.id) return result(d.roster);
            const t=window.IQExtra?.teams.find(t=>t.id===p.get('team'));
            if(t) return result({...t,archiveSubset:true,players:window.IQExtra.players.filter(p=>(p.teams||[]).some(x=>x.id===t.id))});
            return missing();
        }
        if (type === 'profile') {
            if (p.get('player') === d.profile.id)
                return result(d.profile);
            const player = d.stats.players.find(x => x.id === p.get('player')) || window.IQExtra?.players.find(x=>x.id===p.get('player')); 
            if (!player)
                return missing();
            const bio = d.roster.players.find(x => x.id === player.id) || {}; const club=player.teams?.[0] || d.roster;
            return result({ ...player, ...bio, team: club, careerSeasons: archivedCareer(player.reference), seasons: [{ year: 2025, type: 'REG',
                        teams: [{ ...club, players: undefined, total: player.total, average: player.average }] }] });
        }
        if (type === 'schedule' || type === 'season-schedule') {
            const g = d.pbp;
            return result({ games: type === 'season-schedule' || p.get('date') === '2025-10-21'
                    ? [{ id: g.id, status: g.status, scheduled: g.scheduled, home: g.home, away: g.away,
                            home_points: g.home.points, away_points: g.away.points }] : [] });
        }
        if (type === 'pbp')
            return p.get('game') === d.pbp.id ? result(d.pbp) : missing();
        return Object.hasOwn(d, type) ? result(d[type]) : missing();
    }
    window.NBAData = { mode, fetch: request };
})();
