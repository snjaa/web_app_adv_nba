import { Store, check } from './store.js';
import { randomTeams, resolvePreset, select } from './ratings.js';
import { prepare, coach, roll, nextQuarter, possession } from './simulation.js';

export class GameRoom {
  constructor(io, id) {
    this.io = io;
    this.db = new Store(io.db);
    this.id = id;
  }
  async start() {
    if (this.r) return;
    const row = await this.db.match(this.id);
    check(row && !row.finished, 'Game closed.');
    this.r = await this.io.load();
    if (!this.r) {
      const settings = JSON.parse(row.settings),
        teams = [];
      for (const id of [row.a, row.b]) {
        const { team, id: uid, username, rating, avatar } = await this.db.user(id);
        const { presets, active, ...kit } = team;
        const roster =
          settings.format === 'My Team'
            ? resolvePreset(team, this.io.players, settings.bench)
            : Array(5 + settings.bench).fill(null);
        teams.push({
          user: { id: uid, username, rating, avatar },
          kit,
          roster,
          ready: false,
          online: false,
        });
      }
      const k = Number(this.io.eloK);
      this.r = {
        eloK: Number.isInteger(k) && k >= 1 && k <= 100 ? k : 32,
        id: this.id,
        teams,
        seq: 0,
        settings,
        frames: [],
        phase: 'lobby',
        version: 2,
        season: this.io.players[0].season,
        decisions: [],
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
        deadline: Date.now() + 90000,
      };
    } else for (const t of this.r.teams) t.online = false;
    this.phase = this.r.phase;
    await this.persist();
  }
  view() {
    const { seed, initialSeed, decisions, attack, remaining, q, tip, shot, pause, ...publicRoom } =
      this.r;
    return publicRoom;
  }
  async connect(c) {
    await this.start();
    const r = this.r;
    c.side = r.teams.findIndex((t) => t.user.id === c.id);
    if (c.side < 0) {
      if (!(r.phase === 'live' && (await this.db.visible(await this.db.match(r.id), c.id)))) {
        delete c.side;
        check(false, 'Private game.');
      }
    } else {
      r.teams[c.side].online = true;
      delete r.teams[c.side].away;
    }
    if (r.phase === 'lobby' && r.teams.every((x) => x.ready && x.online)) {
      r.phase = 'countdown';
      r.deadline = Date.now() + 3000;
      await this.persist();
    }
    this.broadcast(c);
  }
  async authorized(c) {
    if (this.closed) return true;
    const row = await this.db.match(this.id);
    return row && (await this.db.visible(row, c.id));
  }
  async disconnect(c) {
    if (!this.r || this.closed || !(c.side >= 0) || this.io.clients().some((o) => o.id === c.id))
      return;
    const t = this.r.teams[c.side];
    t.online = false;
    t.away = Date.now();
    this.broadcast();
  }
  broadcast(full) {
    const { frames, ...room } = this.view();
    for (const c of this.io.clients())
      if (c.side !== undefined) {
        if (c === full || room.phase !== 'live')
          c.send({ type: 'state', time: Date.now(), side: c.side, room: { ...room, frames } });
        else c.send({ type: 'sync', time: Date.now(), update: room });
      }
  }
  async persist(frame) {
    const r = this.r;
    await this.io.save(r, frame);
    await this.io.alarm(r.deadline);
    if (this.phase !== r.phase) {
      const previous = this.phase;
      this.phase = r.phase;
      await this.db.run('UPDATE arena_matches SET phase=? WHERE id=?', r.phase, r.id);
      // Countdown and lobby have the same public activity.
      if (r.phase !== 'countdown' || previous !== 'lobby') this.io.notify();
    }
  }
  async cancel() {
    await this.db.cancel(this.id);
    this.closed = true;
    this.r.phase = 'cancelled';
    this.broadcast();
    this.io.notify();
    await this.io.clear();
  }
  async finish() {
    const r = this.r;
    const expected = 1 / (1 + 10 ** ((r.teams[1].user.rating - r.teams[0].user.rating) / 400));
    const delta = r.settings.ranked
      ? Math.round((r.eloK ?? 32) * (Number(r.score[0] > r.score[1]) - expected))
      : 0;
    r.delta = [delta || 0, -delta || 0];
    r.phase = 'finished';
    r.seq++;
    const key = 'arena/replays/' + r.id + '.json';
    await this.io.write(key, {
      ...this.view(),
      initialSeed: r.initialSeed,
      decisions: r.decisions,
    });
    await this.db.finish(r, key);
    this.closed = true;
    this.broadcast();
    this.io.notify();
    await this.io.clear();
  }
  intro() {
    this.r.initialSeed = this.r.seed;
    prepare(this.r);
    this.r.phase = 'intro';
    this.r.deadline = Date.now() + 10000;
  }
  draft(id) {
    const r = this.r;
    if (select(r, this.io.players, id)) this.intro();
    else r.deadline = Date.now() + 1000 * r.settings.timer;
  }
  async command(c, m) {
    const r = this.r;
    check(
      !this.closed && c.side >= 0 && r.teams[c.side].user.id === c.id,
      'Spectators are read-only.'
    );
    check(Date.now() < r.deadline, 'Clock expired. Wait for the next play.');
    const t = r.teams[c.side];
    if (m.action === 'leave' && ['lobby', 'countdown', 'draft'].includes(r.phase))
      return this.cancel();
    if (r.phase === 'lobby') {
      check(m.action === 'ready');
      t.ready = !t.ready;
      if (r.teams.every((x) => x.ready && x.online)) {
        r.phase = 'countdown';
        r.deadline = Date.now() + 3000;
      }
    } else if (r.phase === 'draft') {
      check(
        m.action === 'pick' &&
          c.side === r.turn &&
          m.pick === r.pick &&
          typeof m.id === 'string' &&
          m.id,
        'Wait for your turn.'
      );
      this.draft(m.id);
    } else if (r.phase === 'intro') {
      check(m.action === 'skip');
      t.skip = true;
      if (r.teams.every((x) => x.skip)) r.deadline = Date.now();
    } else {
      check(r.phase === 'live');
      const { action, key, value, slot, out } = m;
      check(r.decisions.length < 260, 'Maximum changes reached.');
      coach(r, c.side, m);
      r.decisions.push({
        seq: r.seq,
        at: Date.now(),
        side: c.side,
        action,
        key: action === 'coach' ? key : undefined,
        value: action === 'coach' ? value : undefined,
        slot: key === 'assign' ? slot : undefined,
        out: action === 'sub' ? out : undefined,
        in: action === 'sub' ? m.in : undefined,
      });
      c.send({ type: 'notice', message: 'Coaching change queued for the next play.' });
    }
    r.seq++;
    await this.persist();
    this.broadcast();
  }
  async tick() {
    if (this.closed) return;
    await this.start();
    const r = this.r,
      now = Date.now();
    if (now < r.deadline) return this.io.alarm(r.deadline);
    if (!(await this.db.match(r.id))) return this.cancel();
    if (r.phase === 'finished') return this.finish();
    if (r.phase === 'lobby') return this.cancel();
    // Do not award a fabricated score. Continue with the saved coaching plan
    // during one-sided disconnects. End abandoned rooms after both leave.
    if (!r.teams.some((t) => t.online)) {
      r.absent ??= now;
      if (now - r.absent >= 60000) return this.cancel();
    } else delete r.absent;
    if (r.phase === 'countdown') {
      if (r.settings.format === 'Random Battle') {
        randomTeams(r, this.io.players, () => roll(r));
        this.intro();
      } else if (r.settings.format === 'My Team') this.intro();
      else {
        r.phase = 'draft';
        r.pick = 0;
        r.turn = r.first = Number(roll(r) < 0.5);
        r.deadline = now + r.settings.timer * 1000;
      }
    } else if (r.phase === 'draft') this.draft();
    else {
      if (r.phase === 'intro') r.phase = 'live';
      if (!r.remaining && r.q >= 4 && r.score[0] !== r.score[1]) return this.finish();
      if (!r.remaining && !r.break) {
        r.break = r.q === 2 ? 'Halftime' : 'End of period';
        r.deadline = now + (r.q === 2 ? 6500 : 3500);
      } else if (r.pause != null && !r.break) {
        const t = r.teams[r.pause];
        t.timeouts--;
        t.energy = t.energy.map((v) => Math.min(100, v + 7));
        r.break = t.kit.name + ' • Timeout';
        delete r.pause;
        r.deadline = now + 8000;
      } else {
        if (!r.remaining) nextQuarter(r);
        r.break = null;
        const first = !r.frame;
        const f = (r.frame = possession(r, now));
        r.frames.push(f);
        r.deadline = now + f.duration;
        await this.persist(f);
        if (first || r.frames.length % 24 === 0) this.broadcastAll();
        else
          for (const c of this.io.clients())
            if (c.side !== undefined)
              c.send({
                type: 'frame',
                time: Date.now(),
                frame: f,
                update: {
                  deadline: r.deadline,
                  score: r.score,
                  break: null,
                  rotation: r.teams.map((t) => ({ on: t.on, timeouts: t.timeouts })),
                },
              });
        return;
      }
    }
    r.seq++;
    await this.persist();
    this.broadcast();
  }
  broadcastAll() {
    for (const c of this.io.clients())
      if (c.side !== undefined)
        c.send({ type: 'state', time: Date.now(), side: c.side, room: this.view() });
  }
}
