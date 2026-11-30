const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

test('highlights distinct players from completed games on the latest Ulaanbaatar day', async () => {
    const context = { window: {} };
    vm.runInNewContext(fs.readFileSync(require.resolve('../js/home-standouts.js'), 'utf8'), context);
    const currentYear = new Date().getUTCFullYear();
    const year = currentYear - 1;
    const games = [
        ['old', '01-02T15:30Z', 'closed'], ['first', '01-02T23:00Z', 'complete'],
        ['next', '01-03T04:00Z', 'closed'], ['missing', '01-03T05:00Z', 'closed'],
        ['in-progress', '01-04T03:00Z', 'inprogress']
    ].map(([id, time, status]) => ({ id, scheduled: year + '-' + time, status }));
    const line = (id, points, rebounds, assists) => ({ id, full_name: id, statistics: { points, rebounds, assists } });
    const summaries = {
        first: [line('A', 35, 12, 9), line('B', 15, 8, 6)],
        next: [line('C', 21, 11, 3), line('D', 9, 5, 8)]
    };
    const requested = [];
    const result = await context.window.HomeStandouts.loadLive(async (type, params) => {
        if (type === 'seasons') return { data: { seasons: [{ year, start_date: year + '-01-01', type: { code: 'REG' } }] } };
        if (type === 'season-schedule') return { data: { games } };
        requested.push(params.game);
        if (params.game === 'missing') throw new Error('Summary unavailable');
        return { data: { home: { alias: 'H', players: summaries[params.game] }, away: { alias: 'A' } } };
    });
    assert.equal(result.date, year + '-01-03');
    assert.equal(result.total, 3);
    assert.equal(result.covered, 2);
    assert.deepEqual(requested, ['first', 'next', 'missing']);
    assert.deepEqual(Array.from(result.picks, p => [p.player.id, p.metric.key, p.stats[p.metric.key]]),
        [['A', 'PTS', 35], ['C', 'REB', 11], ['D', 'AST', 8]]);
});
