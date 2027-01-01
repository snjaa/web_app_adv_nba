import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { localCatalog, adapter, setup } from '../arena/local.js';
import { channel } from '../arena/transport.js';
import { Store, gameSettings, defaultTeam } from '../arena/store.js';
import { GameRoom } from '../arena/room.js';
import { snake, randomTeams, select, resolvePreset, pick, playerRating } from '../arena/ratings.js';
import { roll, prepare, coach, possession, nextQuarter } from '../arena/simulation.js';
import { defaults, analyze, eligible, sum } from '../../frontend/pages/arena/model.js';
import { totals } from '../../frontend/pages/arena/MatchStats.js';
import { arenaGame } from '../../frontend/pages/arena/match-data.js';
import { reconstruction } from '../../frontend/pages/live-replay/arena3d/motion.js';
import { uniforms } from '../../frontend/pages/live-replay/arena3d/venue.js';
import { playerState } from '../../frontend/pages/live-replay/performance.js';
import { timeline } from '../../frontend/pages/arena/motion.js';

import { cuesBetween } from '../../frontend/pages/arena/sound.js';
import { rivals, teams } from '../../frontend/pages/arena/ui.js';
import { contrast } from '../../frontend/js/core/theme.js';

const pool = await localCatalog();
function fixture(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  setup(sql);
  for (const id of ['a', 'b', 'c'])
    sql
      .prepare('INSERT INTO users(id,username_key,favorite_team) VALUES(?,?,?)')
      .run(id, 'coach' + id, 'UTA');
  const db = adapter(sql),
    store = new Store(db);
  let saved, archive;
  const io = {
    db,
    players: pool,
    notify() {},
    save: (r) => (saved = structuredClone(r)),
    load: () => structuredClone(saved),
    alarm() {},
    clear() {},
    write: (k, x) => (archive = structuredClone(x)),
    read: () => archive,
  };
  return { store, io, db };
}
function setupGame(seed = 110, minutes = 12) {
  const r = {
    seq: 0,
    seed,
    settings: { ...defaults, minutes },
    teams: ['a', 'b'].map((username) => ({
      user: { id: username, rating: 1000 },
      roster: Array(8).fill(null),
      kit: defaultTeam({ username }),
    })),
  };
  randomTeams(r, pool, () => roll(r));
  prepare(r);
  return r;
}
test('Archive, role-aware ratings, sample shrinkage, rosters and team chemistry', () => {
  assert.ok(pool.length > 150);
  assert.equal(new Set(pool.map((p) => p.team).filter((t) => t !== 'TOT')).size, 30);
  assert.ok(pool.some((p) => p.team === 'TOT'));
  assert.ok(pool.some((p) => p.form?.games && p.form.latest === '2025-10-21'));
  assert.equal(pool.length, new Set(pool.map((p) => p.id)).size);
  const p = playerRating(
    { primary_position: 'PG', total: { three_points_pct: 1, three_points_att: 1 } },
    'UTA'
  );
  assert.ok(p.threePct > 0.35 && p.threePct < 0.38);
  const r = setupGame(),
    a = r.teams[0];
  for (const t of r.teams) assert.ok(t.roster.every(eligible));
  assert.equal(new Set(r.teams.flatMap((t) => t.roster.map((p) => p.id))).size, 16);
  assert.ok(analyze(a.roster).chemistry > 0);
  const ids = (a.kit.presets[0] = a.roster.map((p) => p.id));
  assert.deepEqual(resolvePreset(a.kit, pool, 3), a.roster);
  ids[2] = ids[1];
  assert.throws(() => resolvePreset(a.kit, pool, 3));
  assert.throws(() => gameSettings({ ...defaults, speed: 30 }));
});
test('Snake order, duplicates, budget reservation and all salary caps', () => {
  assert.deepEqual(
    Array.from({ length: 8 }, (_, i) => snake(i, 0)),
    [0, 1, 1, 0, 0, 1, 1, 0]
  );
  for (const cap of [100, 125, 150, 175, 200]) {
    const r = {
      teams: [0, 1].map(() => ({ roster: Array(8).fill(null) })),
      turn: 0,
      first: 0,
      pick: 0,
      settings: { format: 'Salary Cap', cap },
    };
    for (let i = 0; i < 16; i++) {
      const side = r.turn;
      assert.equal(select(r, pool), i === 15);
      assert.equal(pick(r, pool, r.teams[side].roster.find(Boolean).id), null);
    }
    assert.ok(r.teams.every((t) => sum(t.roster, 'salary') <= cap && t.roster.every(eligible)));
    assert.equal(new Set(r.teams.flatMap((t) => t.roster)).size, 16);
  }
});
test('Social graph, request races, blocks, public profile and spectator policy', async (t) => {
  const { store: s } = fixture(t);
  await assert.rejects(s.social('a', 'a', 'add'));
  await s.social('a', 'b', 'add');
  await assert.rejects(s.social('b', 'a', 'add'));
  await s.social('b', 'a', 'accept');
  assert.equal(await s.relation('a', 'b'), 'friend');
  await s.social('c', 'a', 'add');
  await s.social('a', 'c', 'accept');
  const row = { a: 'a', b: 'b', settings: JSON.stringify(defaults) };
  assert.ok(await s.visible(row, 'c'));
  const p = await s.profile('b', 'a');
  assert.equal(p.user.username, 'coacha');
  assert.equal(p.user.email, undefined);
  await s.social('c', 'b', 'block');
  assert.equal(await s.visible(row, 'c'), false);
  // An unblocked near match can still be suggested.
  assert.deepEqual(
    (await s.search('b', 'coachc')).map((u) => u.id),
    ['a']
  );
  await s.social('c', 'b', 'unblock');
  await s.social('b', 'a', 'remove');
  assert.equal(await s.relation('b', 'a'), 'none');
  await s.social('a', 'b', 'add');
  await s.social('a', 'b', 'cancel');
  await s.social('b', 'a', 'add');
  await s.social('a', 'b', 'decline');
  assert.equal(await s.relation('a', 'b'), 'none');
});
test('renames and avatars follow the same coach across requests, friends, search and ranking', async (t) => {
  const { store } = fixture(t);
  const avatar = '/avatars/default/bolt.svg';
  await store.run(
    'INSERT INTO arena_profiles(id,avatar_path,entered_arena) VALUES(?,?,0)',
    'a',
    avatar
  );
  assert.equal((await store.board('b', 'Global', 0, 10)).rows.length, 0);
  await store.run('UPDATE arena_profiles SET entered_arena=1 WHERE id=?', 'a');
  await store.social('a', 'b', 'add');
  assert.equal((await store.contacts('b'))[0].avatar, avatar);
  await store.social('b', 'a', 'accept');
  await store.run('UPDATE users SET username_key=? WHERE id=?', 'renamed', 'a');
  for (const u of [
    (await store.profile('b', 'a')).user,
    (await store.contacts('b'))[0],
    (await store.search('b', 'renamed', true))[0],
    (await store.board('b', 'Friends', 0, 10)).rows[0],
  ]) {
    assert.equal(u.id, 'a');
    assert.equal(u.username, 'renamed');
    assert.equal(u.avatar, avatar);
  }
  assert.equal(await store.relation('a', 'b'), 'friend');
});
test('Two authenticated peers, invitation, ready, draft timeout, snapshot recovery and spectator controls', async (t) => {
  const { store, io } = fixture(t);
  let room;
  io.start = async (id) => {
    room = new GameRoom({ ...io, clients: () => [] }, id);
    await room.start();
  };
  const hub = channel(io, '');
  const connect = (id) => {
    const inbox = [];
    const ws = {
      readyState: 1,
      send: (s) => inbox.push(JSON.parse(s)),
      close() {
        this.readyState = 3;
      },
    };
    const link = hub.attach(ws, id, async () => true);
    return {
      inbox,
      link,
      post: async (m) => {
        link.message(JSON.stringify(m));
        await hub.run(() => {});
      },
    };
  };
  const a = connect('a'),
    b = connect('b');
  await hub.run(() => {});
  await a.post({ seq: 1, action: 'add', to: 'b' });
  await b.post({ seq: 1, action: 'accept', to: 'a' });
  await a.post({
    seq: 2,
    action: 'challenge',
    settings: { ...defaults, watch: 'Everyone' },
    to: 'b',
  });
  const inv = (await store.invites('b'))[0];
  assert.ok(inv.incoming);
  await b.post({ seq: 2, action: 'join', id: inv.id });
  await b.post({ seq: 2, action: 'join', id: inv.id });
  assert.equal(b.inbox.at(-1).type, 'error');
  assert.ok(room);
  assert.equal((await store.seat('b')).room, room.id);
  const x = { id: 'a', send() {} },
    y = { id: 'b', send() {} },
    z = { id: 'c', send() {} };
  await room.connect(x);
  await room.connect(y);
  await assert.rejects(room.connect(z));
  await room.command(x, { action: 'ready' });
  await room.command(y, { action: 'ready' });
  assert.equal(room.r.phase, 'countdown');
  const advance = async () => {
    room.r.deadline = 0;
    await room.tick();
  };
  await advance();
  assert.equal(room.r.phase, 'draft');
  await assert.rejects(
    room.command([y, x][room.r.turn], { action: 'pick', id: pool[0].id, pick: 0 })
  );
  await advance();
  assert.equal(room.r.pick, 1);
  const snap = structuredClone(room.r.teams.map((t) => t.roster));
  await room.disconnect(x);
  room = new GameRoom({ ...io, clients: () => [] }, room.id);
  await room.connect(x);
  await room.connect(y);
  assert.deepEqual(
    room.r.teams.map((t) => t.roster),
    snap
  );
  for (let n = 1; n < 16; n++) await advance();
  assert.equal(room.r.phase, 'intro');
  await advance();
  await room.connect(z);
  await assert.rejects(room.command(z, { action: 'timeout' }));
  await assert.rejects(room.command(x, { action: 'score', score: 999 }));
  assert.equal(room.view().seed, undefined);
  for (let i = 0; !room.closed && i < 250; i++) await advance();
  assert.equal(room.r.phase, 'finished');
  assert.deepEqual(room.r.delta, [0, 0]);
  assert.equal((await store.history('a', 'a')).rows.length, 1);
  assert.deepEqual((await io.read()).frames, room.r.frames);
  assert.equal((await store.user('a')).rating, 1000);
  a.link.end();
  b.link.end();
  await hub.run(() => {});
});
test('Server rating reward is idempotent and opposite; new matches release seats', async (t) => {
  const { io, store } = fixture(t);
  const r = setupGame();
  r.id = await store.reserve('a', 'b', gameSettings(defaults, true));
  r.settings.ranked = true;
  const room = new GameRoom({ ...io, clients: () => [] }, r.id);
  room.r = r;
  for (let n = 0; n < 8 || r.score[0] === r.score[1]; n++) r.frame = possession(r, n);
  await room.finish();
  await store.finish(r, 'key');
  const a = await store.user('a'),
    b = await store.user('b');
  assert.equal(a.wins + b.wins, 1);
  assert.equal(a.rating + b.rating, 2000);
  assert.equal(Math.abs(a.rating - 1000), 16);
  assert.equal((await store.board('a', 'Weekly')).rows.length, 2);
  assert.ok(!(await store.seat('a')));
});
test('Tactics, lineup changes, bonus, 14-second reset, fatigue and overtime', () => {
  const r = setupGame(),
    t = r.teams[0];
  coach(r, 0, { action: 'sub', in: 6, out: 2 });
  coach(r, 0, { action: 'coach', key: 'tempo', value: 1 });
  assert.throws(() => coach(r, 0, { action: 'coach', key: 'rating', value: 2000 }));
  const b = r.teams[1 - r.attack];
  b.tactics.intentional = true;
  b.fouls = 4;
  const f = possession(r, 0);
  assert.equal(f.ft.length, 2);
  assert.equal(b.fouls, 5);
  assert.equal(t.on[2], 6);
  assert.ok(t.energy[6] < 100);
  assert.equal(t.energy[2], 100);
  r.q = 4;
  nextQuarter(r);
  assert.equal(r.q, 5);
  assert.equal(r.remaining, 120);
});
test('Repeatable simulation and replay across 100 full regulation games', () => {
  const metrics = { points: 0, trips: 0, attempts: 0, fg: 0, three: 0, tpa: 0, seconds: 0 };
  let resets = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const r = setupGame(seed),
      copy = structuredClone(r);
    let prev;
    const frames = [];
    for (let q = 1; q <= 4; q++) {
      if (q > 1) {
        nextQuarter(r);
        nextQuarter(copy);
      }
      while (r.remaining > 0) {
        const f = possession(r, 0);
        copy.frame = possession(copy, 0);
        r.frame = f;
        assert.deepEqual(copy.frame, f);
        assert.deepEqual(timeline(f, f.duration).score, f.after);
        assert.deepEqual(timeline(f, 0).score, f.before);
        if (f.points)
          assert.deepEqual(timeline(f, (f.duration - 900 * f.ft.length) * 0.8).score, f.before);
        assert.ok(f.elapsed > 0 && f.elapsed <= f.shot && f.elapsed <= f.start);
        assert.ok(f.on.every((x) => x.length === 5 && new Set(x).size === 5));
        if (f.board?.[0] === f.a) {
          assert.equal(r.shot, 14);
          resets++;
        }
        if (!prev || prev.q !== q || prev.a !== f.a) metrics.trips++;
        frames.push(f);
        prev = f;
        metrics.seconds += f.elapsed;
      }
    }
    if (seed <= 3) {
      const g = arenaGame({ ...r, frames }),
        draw = reconstruction(g);
      for (const seg of g.segments)
        for (const u of [0, 0.2, 0.5, 0.87, 1]) {
          const { ball, players } = draw(g.at(seg.at(seg.frame.duration * u)));
          assert.equal(players.length, 10);
          assert.ok(
            ball.every(Number.isFinite) &&
              players.every(({ p: [x, , z] }) => x >= 0 && x <= 94 && z >= -25 && z <= 25)
          );
        }
    }
    const replay = totals({ ...r, frames }, frames.length);
    assert.deepEqual(
      replay.box,
      r.teams.map((t) => t.box)
    );
    for (const [i, t] of r.teams.entries()) {
      assert.ok(t.energy.every((x) => x >= 0 && x <= 100));
      assert.equal(sum(t.box, 'sec'), 5 * 48 * 60);
      assert.equal(sum(t.box, 'pts'), r.score[i]);
      for (const p of t.box) {
        assert.equal(p.pts, 2 * p.fg + p.three + p.ft);
        assert.ok(p.ft <= p.fta && p.three <= p.tpa && p.fg <= p.fga);
      }
      metrics.points += r.score[i];
      metrics.attempts += sum(t.box, 'fga');
      for (const k of ['fg', 'three', 'tpa']) metrics[k] += sum(t.box, k);
    }
  }
  const fg = metrics.fg / metrics.attempts;
  assert.equal(metrics.seconds, 100 * 48 * 60);
  assert.ok(resets > 250);
  assert.ok(fg > 0.32 && fg < 0.62);
  assert.ok(metrics.trips / 200 > 70 && metrics.trips / 200 < 125);
  console.log(
    'Arena regulation per team',
    metrics.points / 200,
    'points',
    metrics.trips / 200,
    'possessions',
    fg.toFixed(3),
    'FG',
    (metrics.three / metrics.tpa).toFixed(3),
    '3PT'
  );
});

test('Ranked queue pairs compatible coaches and locks the server Elo factor at room creation', async (t) => {
  const { store, io } = fixture(t);
  let room;
  io.eloK = '24';
  io.start = async (id) => {
    room = new GameRoom({ ...io, clients: () => [] }, id);
    await room.start();
  };
  const hub = channel(io, '');
  const links = ['a', 'b', 'c'].map((id) =>
    hub.attach({ readyState: 1, send() {}, close() {} }, id, async () => true)
  );
  try {
    const queue = async (i, format) => {
      links[i].message(
        JSON.stringify({ seq: 1, action: 'queue', settings: { format, minutes: 1, eloK: 99 } })
      );
      await hub.run(() => {});
    };
    await queue(0, 'Random Battle');
    await queue(1, 'Salary Cap');
    assert.equal(room, undefined);
    await queue(2, 'Random Battle');
    const r = room.r;
    assert.equal(r.settings.ranked, true);
    assert.equal(r.settings.minutes, defaults.minutes);
    assert.equal(r.eloK, 24);
    assert.equal((await store.seat('b')) == null, true);
    randomTeams(r, pool, () => roll(r));
    room.intro();
    while (r.score[0] === r.score[1]) r.frame = possession(r, 0);
    await room.finish();
    assert.equal(Math.abs((await store.user('a')).rating - 1000), 12);
    assert.equal((await store.user('a')).rating + (await store.user('c')).rating, 2000);
  } finally {
    for (const link of links) link.end();
    await hub.run(() => {});
  }
});

test('Hub isolates social updates, including invitation cancellation, from unrelated sessions', async (t) => {
  const { io } = fixture(t);
  const hub = channel(io, '');
  const clients = Array.from({ length: 32 }, (_, i) => (i < 3 ? 'abc'[i] : 'load' + i));
  const messages = new Map();
  const links = [];
  let requests = 0;
  const prepare = io.db.prepare;
  io.db.prepare = (q) => {
    requests++;
    return prepare(q);
  };
  try {
    for (const id of clients) {
      if (id.length > 1)
        io.db
          .prepare('INSERT INTO users(id,username_key,favorite_team) VALUES(?,?,?)')
          .bind(id, id, '')
          .run();
      messages.set(id, []);
      links.push(
        hub.attach(
          {
            readyState: 1,
            send(x) {
              messages.get(id).push(JSON.parse(x));
            },
            close() {},
          },
          id,
          async () => true
        )
      );
    }
    await hub.run(() => {});
    assert.equal(messages.get('load31').length, 1);
    const send = async (i, m) => {
      links[i].message(JSON.stringify(m));
      await hub.run(() => {});
    };
    await send(0, { seq: 1, action: 'add', to: 'b' });
    await send(1, { seq: 1, action: 'accept', to: 'a' });
    requests = 0;
    await send(0, { seq: 2, action: 'challenge', to: 'b', settings: defaults });
    const [challenge] = messages.get('b').at(-1).challenges;
    assert.ok(requests < 45);
    await send(1, { seq: 2, action: 'reject', id: challenge.id });
    assert.deepEqual(messages.get('a').at(-1).challenges, []);
    assert.deepEqual(messages.get('b').at(-1).challenges, []);
    assert.ok(clients.slice(2).every((id) => messages.get(id).length === 1));
    links[0].end();
    await hub.run(() => {});
    assert.equal(messages.get('b').at(-1).people[0].activity, 'Offline');
  } finally {
    links.forEach((l) => l.end());
    await hub.run(() => {});
  }
});

test('Sixth foul uses an eligible reserve or an extra penalty with five remaining', () => {
  for (const reserves of [true, false]) {
    const r = setupGame();
    const defense = r.teams[1 - r.attack];
    defense.tactics.intentional = true;
    for (const [i, p] of defense.box.entries()) p.pf = i < 5 ? 5 : reserves ? 0 : 6;
    const f = possession(r, 0);
    if (reserves) {
      assert.equal(f.disqualified, f.defender);
      const next = possession(r, 0);
      assert.ok(!next.on[1 - f.a].includes(f.defender));
    } else {
      assert.equal(f.shortHanded, true);
      assert.equal(f.ft.length, 1);
      assert.equal(r.attack, f.a);
      assert.equal(r.shot, 22);
    }
    assert.equal(new Set(defense.on).size, 5);
  }
});

function season(seed, minutes = 12) {
  const r = setupGame(seed, minutes);
  r.frames = [];
  r.id = 'room-' + seed;
  let now = 1000;
  do {
    if (!r.remaining) nextQuarter(r);
    while (r.remaining) {
      r.frame = possession(r, now);
      r.frames.push(r.frame);
      now += r.frame.duration;
    }
  } while (r.q < 4 || r.score[0] === r.score[1]);
  return r;
}

test('Flight, separation and movement are reproducible across play boundaries', () => {
  const r = season(45),
    g = arenaGame(r),
    draw = reconstruction(g);
  let shots = 0,
    fouls = 0;
  for (const seg of g.segments) {
    const f = seg.frame;
    if (f.ft.length) fouls++;
    if (f.make) {
      shots++;
      const hit = draw(g.at(seg.start + seg.main * 0.87));
      assert.deepEqual(hit.ball, [f.a ? 5.25 : 88.75, 10, 0]);
    }
    for (let i = 0; i <= 30; i++) {
      const t = seg.at((f.duration * i) / 30);
      const frame = draw(g.at(t));
      assert.ok(frame.ball[1] >= 0.39);
      assert.equal(frame.players.length, 10);
      for (const [j, p] of frame.players.entries()) {
        assert.ok([...p.forward, ...p.p, p.air].every(Number.isFinite));
        for (const other of frame.players.slice(j + 1))
          assert.ok(
            Math.hypot(p.p[0] - other.p[0], p.p[2] - other.p[2]) > 2.7,
            'separation at ' +
              t +
              ' ' +
              JSON.stringify([j, p.p, other.p, g.at(t).e.type, g.at(t).b.type])
          );
      }
      if (i === 0 && t > 0) {
        const before = draw(g.at(t - 0.00001));
        assert.ok(
          Math.hypot(...before.ball.map((x, j) => x - frame.ball[j])) < 0.1,
          'ball at ' + t
        );
        assert.ok(
          before.players.every(
            ({ p }, j) =>
              Math.hypot(p[0] - frame.players[j].p[0], p[2] - frame.players[j].p[2]) < 0.1
          )
        );
      }
    }
  }
  assert.ok(shots > 40 && fouls > 5);
});

test('Arena Studio respects the room clock, lineups, shot results, and box scores through OT', () => {
  let ot = false,
    subs = false;
  for (let seed = 1; seed <= 32; seed++) {
    const r = season(seed, seed === 1 ? 12 : seed === 2 ? 6 : seed === 3 ? 3 : 1);
    const g = arenaGame(r);
    const end = g.at(g.total);
    if (r.q > 4) ot = true;
    assert.equal(g.periods.length, r.q);
    assert.deepEqual(end.e.score, r.score);
    assert.ok(end.e.verified);
    for (const [k, team] of r.teams.entries()) {
      for (const [i, box] of team.box.entries()) {
        const row = end.rows.get(k + '-' + i);
        for (const key of Object.keys(box))
          assert.equal(
            Math.round(row[{ sec: 'min', off: 'oreb', tpa: 'ta' }[key] || key]),
            box[key],
            key
          );
      }
    }
    for (const seg of g.segments) {
      const f = seg.frame;
      const first = g.at(seg.start);
      const last = g.at(seg.end);
      assert.equal(last.e.q, f.q);
      assert.equal(last.left, f.end);
      assert.equal(last.e.segment.frame.seq, f.seq);
      if (f.subs.some(Boolean)) subs = true;
      assert.equal(first.e.pos, f.a);
      assert.deepEqual(
        first.e.line,
        f.on.flatMap((ids, k) => ids.map((i) => k + '-' + i))
      );
      assert.equal(new Set(first.e.line).size, 10);
      assert.equal(first.left, f.start);
      assert.equal(first.e.shot_clock, f.shot);
      for (const u of [0, 0.33, 0.8, 0.9, 1]) {
        const s = g.at(seg.at(f.duration * u)),
          old = timeline(f, f.duration * u);
        assert.deepEqual(s.e.score, old.score);
        if (u !== 1) assert.ok(Math.abs(Math.ceil(s.left - 1e-8) - old.clock) <= 1);
      }
    }
    assert.ok([...g.at(0).rows.values()].every((x) => !x.pts && !x.min && !x.since));
  }
  assert.ok(subs && ot);
});

test('Arena duplicate and reordered frames, shared draft picks, colliding uniforms and local rewind', () => {
  const r = season(9, 3);
  r.teams[1].roster[0] = r.teams[0].roster[0];
  r.teams[1].kit = { ...r.teams[0].kit, abbr: 'BOS' };
  const a = arenaGame(r),
    b = arenaGame({ ...r, frames: [...r.frames, r.frames[0]].reverse() });
  const kits = uniforms(a.clubs);
  assert.ok(contrast(kits[0].shirt, kits[1].shirt) > 2.3);
  assert.notEqual(a.clubs[0].tone, a.clubs[1].tone);
  assert.equal(a.people.size, 16);
  assert.equal(a.total, b.total);
  const left = reconstruction(a),
    right = reconstruction(b);
  for (const t of [a.total, 0.51 * a.total, 0, 21, 2]) {
    assert.deepEqual(left(a.at(t)).players, right(b.at(t)).players);
    assert.deepEqual(left(a.at(t)).ball, right(b.at(t)).ball);
  }
  assert.ok(a.fx.points < 28);
  const final = a.at(a.total),
    hot = [...a.people.keys()].find((id) => playerState(final, id).active.length);
  assert.ok(hot);
  assert.equal(playerState(a.at(0), hot).active.length, 0);
  for (const seg of a.segments.slice(0, 8)) {
    const frame = seg.frame,
      next = arenaGame({ ...r, frames: r.frames.filter((x) => x.seq <= frame.seq) });
    const time = next.edge(frame.t0 + frame.duration * 0.6);
    assert.deepEqual(next.at(time).e.score, a.at(time).e.score);
    assert.deepEqual(reconstruction(next)(next.at(time)).players, left(a.at(time)).players);
  }
});

test('Replay privacy follows blocks and deletion schedules just the saved replay', async (t) => {
  const { io, store: s, db } = fixture(t);
  const r = setupGame();
  r.id = await s.reserve('a', 'b', gameSettings({ ...defaults, watch: 'Friends' }));
  r.frame = possession(r, 0);
  r.delta = [0, 0];
  const key = 'arena/replays/' + r.id + '.json';
  await s.finish(r, key);
  const row = await s.match(r.id);
  assert.equal(await s.visible(row, 'c'), false);
  await s.social('c', 'a', 'add');
  await s.social('a', 'c', 'accept');
  assert.equal(await s.visible(row, 'c'), true);
  await s.social('b', 'c', 'block');
  assert.equal(await s.visible(row, 'c'), false);
  db.prepare('DELETE FROM users WHERE id=?').bind('a').run();
  assert.ok(!(await s.match(r.id)));
  assert.deepEqual(
    (await s.all('SELECT path FROM arena_cleanup')).map((x) => x.path),
    [key]
  );
});

test('Arena gameplay cues follow ball contact, fouls and free throws across playback rates', () => {
  const f = {
    duration: 1000,
    elapsed: 10,
    shot: 24,
    start: 20,
    before: [0, 0],
    a: 0,
    ft: [],
    kind: 'Steal',
  };
  assert.deepEqual(cuesBetween(f, 600, 1000), []);
  assert.deepEqual(cuesBetween({ ...f, kind: 'Reach-in foul' }, 600, 1000), ['whistle']);
  assert.deepEqual(cuesBetween({ ...f, shot: 12, kind: 'Shot clock violation' }, 500, 1000), [
    'clock',
    'whistle',
  ]);
  const shot = { ...f, kind: 'Layup', pass: 'Bounce', handler: 0, shooter: 1, make: false };
  assert.deepEqual(cuesBetween(shot, 400, 1000), ['bounce', 'rim']);
  assert.deepEqual(cuesBetween({ ...shot, block: true }, 650, 1000), ['block']);
  const foul = { ...shot, duration: 2800, ft: [false, true] };
  assert.deepEqual(cuesBetween(foul, 700, 2800), ['whistle', 'rim', 'net']);
  assert.deepEqual(cuesBetween(foul, 2800, 2800), []);
  assert.deepEqual(cuesBetween(foul, 2800, 0), []);
  assert.deepEqual(cuesBetween({ ...shot, make: true }, 870, 980), []);
});

test('Arena chooses a contrasting kit across all team pairings including identical clubs', () => {
  assert.equal(teams.size, 30);
  for (const a of teams.values())
    for (const b of teams.values()) {
      const [home, away] = rivals({ ...a, jersey: a.primary }, { ...b, jersey: b.primary });
      assert.equal(home, a.primary);
      assert.ok(contrast(home, away) > 2.3, a.alias + ' vs ' + b.alias);
    }
});

test('Arena transport enforces packet size, request rate and session revocation before dispatch', async (t) => {
  const { io } = fixture(t);
  const hub = channel(io, '');
  const settle = () => hub.run(() => {});
  for (const [mode, expected] of [
    ['binary', 4009],
    ['utf8', 4009],
    ['burst', 4029],
    ['revoked', 4003],
    ['malformed', 4003],
  ]) {
    let valid = true;
    const sent = [];
    const ws = {
      readyState: 1,
      send: (raw) => sent.push(JSON.parse(raw)),
      close(code) {
        this.code = code;
        this.readyState = 3;
      },
    };
    const stream = hub.attach(ws, 'a', async () => valid);
    await settle();
    assert.equal(hub.size(), 1);
    sent.length = 0;
    if (mode === 'binary') stream.message(new Uint8Array(2));
    if (mode === 'utf8') stream.message('а'.repeat(2049));
    if (mode === 'malformed') stream.message('{');
    if (mode === 'burst')
      for (let seq = 1; seq <= 36; seq++) stream.message(JSON.stringify({ seq, action: 'ping' }));
    if (mode === 'revoked') {
      valid = false;
      stream.message(JSON.stringify({ seq: 1, action: 'ping' }));
    }
    await settle();
    assert.equal(ws.code, expected, mode);
    assert.equal(sent.length, 0);
    stream.end();
    await settle();
    assert.equal(hub.size(), 0);
  }
});
