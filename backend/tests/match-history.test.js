import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { setup, adapter } from '../arena/local.js';
import { Store } from '../arena/store.js';
import { Hub } from '../arena/hub.js';
import { defaults } from '../../frontend/pages/arena/model.js';
import { historyResult } from '../../frontend/pages/arena/MatchHistory.js';

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  setup(db);
  t.after(() => db.close());
  const store = new Store(adapter(db));
  for (const id of ['a', 'b', 'c'])
    db.prepare('INSERT INTO users(id,username_key) VALUES(?,?)').run(id, 'coach' + id);
  async function finish(at, score = [81, 68], other = 'b', ot = 0) {
    const id = await store.reserve('a', other, defaults);
    const teams = ['a', other].map((id) => ({
      user: { id, rating: 1000 },
      tactics: { offense: 'Balanced', defense: 'Zone' },
      box: Array(5).fill({ sec: 60 * (defaults.minutes * 4 + defaults.overtime * ot) }),
    }));
    await store.finish({ id, teams, score, delta: [0, 0], frame: { q: ot + 4 } }, 'replays/' + id);
    await store.run('UPDATE arena_matches SET finished=? WHERE id=?', at, id);
    return id;
  }
  return { store, finish };
}
test('History excludes unfinished, cancelled and incomplete games and separates a single final', async (t) => {
  const { store, finish } = fixture(t);
  const page = () => store.historyPage('a', 'a', { page: 0 });
  const cancelled = await finish(40);
  await store.run("UPDATE arena_matches SET phase='cancelled' WHERE id=?", cancelled);
  const incomplete = await finish(50);
  await store.run("UPDATE arena_matches SET score='[null,10]' WHERE id=?", incomplete);
  const live = await store.reserve('a', 'b', defaults);
  assert.equal((await page()).latest, undefined);
  await store.cancel(live);
  const id = await finish(30);
  const { latest, rows, counts, pages } = await page();
  assert.equal(latest.id, id);
  assert.deepEqual(rows, []);
  assert.equal(counts.all, 0);
  assert.equal(pages, 0);
  assert.equal(historyResult({ ...latest, phase: 'live' }, 'a'), null);
  assert.equal(historyResult({ ...latest, winnerId: null }, 'a'), null);
  assert.equal(historyResult(latest, 'c'), null);
});
test('History keeps winner and scores attached to IDs in both seats after account updates, including OT', async (t) => {
  const { store, finish } = fixture(t);
  const id = await finish(100);
  await finish(200, [120, 121], 'b', 2);
  await finish(150, [104, 101], 'b', 1);
  await store.run("UPDATE users SET username_key='renamed' WHERE id='b'");
  await store.run("UPDATE arena_profiles SET avatar_path='/avatars/b/photo.png' WHERE id='b'");
  for (const viewer of ['a', 'b']) {
    const data = await store.historyPage(viewer, viewer, { page: 0 });
    const [last, ot, reg] = [data.latest, ...data.rows].map((m) => historyResult(m, viewer));
    assert.equal(last.winnerId, 'b');
    assert.equal(last.players[0].id, viewer);
    assert.deepEqual(
      last.players.map((p) => p.score),
      viewer === 'a' ? [120, 121] : [121, 120]
    );
    assert.equal(last.players.find((p) => p.won).avatar, '/avatars/b/photo.png');
    assert.equal(last.summary, (viewer === 'b' ? 'You' : 'renamed') + ' won by 1 point');
    assert.equal(last.final, 'FINAL / 2OT');
    assert.equal(ot.final, 'FINAL / OT');
    assert.equal(reg.final, 'FINAL');
    assert.equal(reg.id, id);
    assert.equal(reg.summary, (viewer === 'a' ? 'You' : 'coacha') + ' won by 13 points');
    assert.equal(reg.won, viewer === 'a');
    assert.equal(last.won, viewer === 'b');
  }
});
test('History filters all visible previous games before paging, respects blocks and replay privacy', async (t) => {
  const { store, finish } = fixture(t);
  const old = await finish(1, [40, 41], 'c');
  for (let i = 2; i <= 24; i++) await finish(i, i % 2 ? [40, 41] : [81, 68]);
  const page = (args = {}) => store.historyPage('a', 'a', { page: 0, ...args });
  const first = await page(),
    second = await page({ page: 1 });
  assert.equal(first.rows.length, 20);
  assert.deepEqual(first.counts, { all: 23, wins: 11, losses: 12 });
  assert.equal(first.pages, 2);
  assert.equal(second.rows.length, 3);
  assert.equal(second.latest.id, first.latest.id);
  assert.equal(new Set([first.latest, ...first.rows, ...second.rows].map((g) => g.id)).size, 24);
  assert.equal((await page({ filter: 'wins' })).rows.length, 11);
  const match = await page({ query: 'ACHc', filter: 'losses' });
  assert.deepEqual(
    match.rows.map((g) => g.id),
    [old]
  );
  assert.equal((await page({ query: 'achc', filter: 'wins' })).rows.length, 0);
  assert.equal((await page({ query: '%' })).rows.length, 0);
  assert.equal((await store.historyPage('c', 'b', { page: 0 })).latest.replay, false);
  await store.social('a', 'c', 'block');
  assert.equal((await page()).counts.all, 22);
  await assert.rejects(store.historyPage('c', 'a', { page: 0 }));
});
test('History and replay requests correlate replies and reject missing or different archives', async (t) => {
  const { store, finish } = fixture(t);
  const id = await finish(1);
  let archive;
  const hub = new Hub({ db: store.db, read: () => archive });
  const packets = [];
  const c = { id: 'b', send: (m) => packets.push(m) };
  await hub.command(c, { action: 'history', reply: true, seq: 1, to: 'b', page: 0 });
  assert.equal(packets[0].replyTo, 1);
  assert.equal(packets[0].latest.id, id);
  const replay = () => hub.command(c, { action: 'replay', reply: true, seq: 2, id });
  await assert.rejects(replay(), /unavailable/);
  archive = {
    id: 'other',
    phase: 'finished',
    teams: ['a', 'b'].map((id) => ({ user: { id } })),
    frames: [{}],
  };
  await assert.rejects(replay(), /unavailable/);
  archive.id = id;
  await replay();
  assert.equal(packets[1].side, 1);
  assert.equal(packets[1].room.id, id);
  assert.equal(packets[1].replyTo, 2);
  archive.frames = [];
  await assert.rejects(replay(), /unavailable/);
});
