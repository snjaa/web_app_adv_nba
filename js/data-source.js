/* Data access is separate from UI components. No API key belongs in this file. */
(() => {
    'use strict';
    const mode = new URLSearchParams(location.search).get('data') === 'live' ? 'live' : 'snapshot';
    let snapshot;
    const load = () => snapshot ||= fetch('data/snapshot.json').then(r => {
        if (!r.ok)
            throw new Error('Хадгалсан өгөгдөл олдсонгүй. data/snapshot.json файлаа шалгана уу.');
        return r.json();
    });
    const result = (data, status = 200) => new Response(JSON.stringify(status === 200
        ? { data, fetchedAt: '2026-11-02T00:00:00Z', source: 'Saved NBA response — offline snapshot' }
        : { error: data }), { status, headers: { 'Content-Type': 'application/json' } });
    async function request(url, options) {
        if (mode === 'live')
            return fetch(url, options);
        const p = new URL(url, location.href).searchParams;
        const type = p.get('type');
        if (['profile', 'roster'].includes(type) && !window.Auth?.user) return result('Эхлээд нэвтэрнэ үү.', 401);
        const d = await load();
        const missing = () => result('Жишээ багцад энэ мэдээлэл байхгүй. Бодит API горимд шилжүүлж үзнэ үү.', 404);
        if (p.has('season') && (p.get('season') !== '2025' || p.get('stage') !== 'REG'))
            return missing();
        if (type === 'team-stats')
            return p.get('team') === d.stats.id ? result(d.stats) : missing();
        if (type === 'roster')
            return p.get('team') === d.roster.id ? result(d.roster) : missing();
        if (type === 'profile') {
            if (p.get('player') === d.profile.id)
                return result(d.profile);
            const player = d.stats.players.find(x => x.id === p.get('player'));
            if (!player)
                return missing();
            const bio = d.roster.players.find(x => x.id === player.id) || {};
            return result({ ...player, ...bio, team: d.roster, seasons: [{ year: 2025, type: 'REG',
                        teams: [{ ...d.stats, players: undefined, total: player.total, average: player.average }] }] });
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
    const notice = document.getElementById('data-notice');
    notice.append(document.createTextNode(mode === 'snapshot'
        ? 'ХАДГАЛСАН ЖИШЭЭ · 2025–26 улирал · Шууд мэдээлэл биш. 30 багийн хүснэгт, OKC-ийн статистик, 2025-10-21 тоглолтын бүртгэл. '
        : 'API ГОРИМ · Дотоод JavaScript серверээр өгөгдөл авна. '));
    const link = document.createElement('a');
    link.href = mode === 'snapshot' ? '?data=live' : '?data=snapshot';
    link.textContent = mode === 'snapshot' ? 'API горим' : 'Жишээ горим';
    notice.append(link);
})();
