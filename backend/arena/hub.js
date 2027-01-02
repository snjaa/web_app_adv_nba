import { matchSQL, Store, check, gameSettings } from './store.js';
import { validateTeam, resolvePreset } from './ratings.js';

export class Hub {
  constructor(io) {
    this.io = io;
    this.db = new Store(io.db);
    this.queue = new Map();
    this.watchers = new Map();
    this.contacts = new Map();
    this.searches = new Map();
  }
  // Shared by every socket for this account, including reconnects.
  limitSearch(id) {
    const now = Date.now();
    const entry = this.searches.get(id) || { at: now, credits: 18 };
    const credits = Math.min(18, entry.credits + (now - entry.at) / 500);
    check(credits >= 1, 'Too many searches. Wait a moment and try again.');
    if (this.searches.size > 256)
      for (const [key, value] of this.searches)
        if (now - value.at > 10000) this.searches.delete(key);
    this.searches.set(id, { at: now, credits: credits - 1 });
  }
  online(id) {
    return this.io.clients().some((c) => c.id === id);
  }
  async connect(client) {
    await this.db.run(
      'INSERT INTO arena_profiles(id) SELECT id FROM users WHERE id=? ON CONFLICT(id) DO UPDATE SET entered_arena=1 WHERE entered_arena=0',
      client.id
    );
    await this.changed(client.id);
  }
  async changed(id, other) {
    // A private invitation or connection change only affects the people involved.
    const affected = new Set([id]);
    if (other) affected.add(other);
    else for (const [peer, ids] of this.contacts) if (ids.has(id)) affected.add(peer);
    await this.refresh(affected);
  }
  async disconnect({ id }) {
    if (!this.online(id)) {
      this.queue.delete(id);
      this.watchers.delete(id);
      this.contacts.delete(id);
      await this.changed(id);
    }
  }
  async refresh(only, profileChange = false) {
    const db = this.db;
    const clients = this.io.clients().filter((c) => !only || only.has(c.id));
    if (!clients.length) return;
    const rooms = await db.all(matchSQL + ' WHERE m.finished IS NULL');
    const active = new Map(
      rooms.flatMap((m) => [
        [m.a, m],
        [m.b, m],
      ])
    );
    const online = new Set(this.io.clients().map((c) => c.id));
    // Refresh snapshots per distinct connected coach, not per browser tab.
    for (const id of new Set(clients.map((c) => c.id))) {
      if (!(await db.one('SELECT id FROM users WHERE id=?', id))) continue;
      const me = await db.user(id),
        people = await db.contacts(id);
      this.contacts.set(id, new Set(people.map((u) => u.id)));
      const [challenges, leaders, recent, place] = await Promise.all([
        db.invites(id),
        db.board(id, 'Global', 0, 3),
        db.history(id, id, 0, 3),
        db.place(me),
      ]);
      const live = [];
      const friends = new Set(people.filter((u) => u.relation === 'friend').map((u) => u.id));
      const blocked = await db.blocked(id);
      for (const m of rooms)
        if (m.phase === 'live' && db.permitted(m, id, friends, blocked)) live.push(db.summary(m));
      for (const u of people) {
        const r = active.get(u.id);
        u.activity =
          u.relation === 'blocked' || !online.has(u.id)
            ? 'Offline'
            : r
              ? { live: 'In Game', intro: 'In Game', draft: 'In Draft' }[r.phase] || 'In Lobby'
              : this.watchers.has(u.id)
                ? 'Spectating'
                : this.queue.has(u.id)
                  ? 'In Lobby'
                  : 'Online';
        if (r && live.some((x) => x.id === r.id)) u.watch = r.id;
      }
      const ids = me.team.presets[me.team.active].slice(0, 5);
      me.starters = ids.some(Boolean)
        ? ids.map((x) => this.io.players.find((p) => p.id === x)?.name)
        : [];
      const msg = {
        type: 'home',
        profileChange,
        time: Date.now(),
        me,
        people,
        challenges,
        leaders: leaders.rows,
        recent: recent.rows,
        place,
        live,
        room: active.get(id)?.id,
        matchup: active.has(id) ? db.summary(active.get(id), false) : undefined,
        queue: this.queue.get(id)?.format,
      };
      for (const c of clients) if (c.id === id) c.send(msg);
    }
  }
  async create(a, b, settings) {
    const db = this.db;
    check(this.online(a) && this.online(b), 'Both coaches must be online.');
    check(!(await db.seat(a)) && !(await db.seat(b)), 'A coach is already playing.');
    if (settings.format === 'My Team')
      for (const id of [a, b])
        resolvePreset((await db.user(id)).team, this.io.players, settings.bench);
    const room = await db.reserve(a, b, settings);
    this.queue.delete(a);
    this.queue.delete(b);
    this.watchers.delete(a);
    this.watchers.delete(b);
    try {
      await this.io.start(room);
    } catch (e) {
      await db.cancel(room);
      throw e;
    }
  }
  async command(c, m) {
    const { id } = c,
      { action, to } = m,
      db = this.db;
    if (['join', 'replay', 'reject'].includes(action))
      check(typeof m.id === 'string' && m.id.length === 36);
    if (
      [
        'add',
        'accept',
        'cancel',
        'decline',
        'block',
        'unblock',
        'remove',
        'profile',
        'challenge',
        'history',
      ].includes(action)
    )
      check(typeof to === 'string' && to.length > 0);
    if (action === 'watching' && m.id) check(typeof m.id === 'string' && m.id.length === 36);
    if (to !== undefined) check(typeof to === 'string' && to.length < 80);
    if (['add', 'accept', 'decline', 'cancel', 'remove', 'block', 'unblock'].includes(action)) {
      if (m.reply && ['accept', 'cancel', 'decline'].includes(action))
        check(m.requestedAt !== undefined);
      await db.social(id, to, action, m.requestedAt);
      if (!m.reply) c.send({ type: 'notice', message: 'Friends updated.', reset: true });
      return this.changed(id, to);
    } else if (action === 'search') {
      this.limitSearch(id);
      const rows = await db.search(id, m.query, m.exact === true);
      for (const u of rows) {
        u.activity = this.online(u.id) ? 'Online' : 'Offline';
      }
      return c.send({ type: 'search', replyTo: m.reply ? m.seq : undefined, rows });
    } else if (action === 'profile') {
      const result = await db.profile(id, to);
      result.user.activity = this.online(to) ? 'Online' : 'Offline';
      return c.send({ type: 'profile', ...result });
    } else if (action === 'pool') return c.send({ type: 'pool', players: this.io.players });
    else if (action === 'team') {
      check(!(await db.seat(id)), 'Finish the current game first.');
      const team = validateTeam(m.team, this.io.players);
      await db.run('UPDATE arena_profiles SET team=? WHERE id=?', JSON.stringify(team), id);
      c.send({ type: 'notice', message: 'Team and presets saved.' });
    } else if (action === 'challenge') {
      check(this.online(to), 'That friend is offline.');
      await db.invite(id, to, gameSettings(m.settings));
      return this.changed(id, to);
    } else if (action === 'join') {
      const r = await db.one(
        'SELECT * FROM arena_challenges WHERE id=? AND recipient=? AND expires>?',
        m.id,
        id,
        Date.now()
      );
      check(r && (await db.relation(id, r.sender)) === 'friend', 'Invitation unavailable.');
      await this.create(r.sender, id, JSON.parse(r.settings));
      return this.refresh();
    } else if (action === 'reject') {
      const invite = await db.one(
        'DELETE FROM arena_challenges WHERE id=?1 AND (sender=?2 OR recipient=?2) RETURNING sender,recipient',
        m.id,
        id
      );
      check(invite, 'Invitation unavailable.');
      return this.refresh(new Set([invite.sender, invite.recipient]));
    } else if (action === 'queue') {
      check(!(await db.seat(id)));
      const settings = gameSettings(m.settings, true),
        u = await db.user(id);
      if (settings.format === 'My Team') resolvePreset(u.team, this.io.players, settings.bench);
      const peers = [...this.queue.entries()]
        .filter(([uid, q]) => uid !== id && q.format === settings.format && this.online(uid))
        .sort((a, b) => Math.abs(a[1].rating - u.rating) - Math.abs(b[1].rating - u.rating));
      for (const [uid] of peers) {
        if (['blocked', 'hidden'].includes(await db.relation(id, uid))) continue;
        await this.create(uid, id, settings);
        return this.refresh();
      }
      this.queue.set(id, { rating: u.rating, format: settings.format });
    } else if (action === 'unqueue') this.queue.delete(id);
    else if (['board', 'history'].includes(action)) {
      check(Number.isInteger(m.page) && m.page >= 0 && m.page < 10000);
      if (action === 'history' && m.reply)
        return c.send({ type: 'history', replyTo: m.seq, ...(await db.historyPage(id, to, m)) });
      const result =
        action === 'board' ? await db.board(id, m.scope, m.page) : await db.history(id, to, m.page);
      return c.send({ type: 'list', ...result });
    } else if (action === 'replay') {
      const row = await db.match(m.id);
      check(
        row?.replay &&
          row.phase === 'finished' &&
          row.finished != null &&
          (await db.visible(row, id)),
        'Replay unavailable.'
      );
      const archive = await this.io.read(row.replay);
      check(
        archive?.id === row.id &&
          archive.phase === 'finished' &&
          archive.frames?.length &&
          archive.teams?.[0]?.user?.id === row.a &&
          archive.teams?.[1]?.user?.id === row.b,
        'Replay unavailable.'
      );
      archive.teams.forEach((team, i) =>
        Object.assign(team.user, {
          username: i ? row.second_name : row.first_name,
          avatar: i ? row.second_avatar : row.first_avatar,
        })
      );
      return c.send({
        type: 'replay',
        replyTo: m.reply ? m.seq : undefined,
        room: archive,
        side: [row.a, row.b].indexOf(id),
      });
    } else if (action === 'watching') {
      if (m.id) {
        const r = await db.match(m.id);
        check(r?.phase === 'live' && (await db.visible(r, id)));
        this.watchers.set(id, m.id);
      } else this.watchers.delete(id);
    } else if (action === 'refresh') {
      return this.refresh(new Set([id]));
    } else check(false);
    await this.changed(id);
  }
}
