import { publicFields, searchTerm, findUsers } from './friend-search.js';
import { defaults, settings } from '../../frontend/pages/arena/model.js';
import { teams } from '../../frontend/js/core/theme.js';
export function check(condition, message = 'Invalid command.') {
  if (!condition) throw Object.assign(Error(message), { public: true });
}
export function gameSettings(input, ranked = false) {
  const result = { ranked };
  for (const [key, options] of Object.entries(settings)) {
    const value = ranked && key !== 'format' ? defaults[key] : input?.[key];
    check(options.includes(value), 'Invalid match settings.');
    result[key] = value;
  }
  return result;
}
export function defaultTeam(user) {
  const team = teams.get(user.favorite);
  return {
    name: user.username.slice(0, 20) + ' Five',
    abbr: (user.username.slice(0, 3) + 'IQ').slice(0, 3).toUpperCase(),
    primary: team?.primary || '#4527b9',
    secondary: team?.secondary || '#d7f567',
    jersey: team?.primary || '#4527b9',
    emblem: 'Bolt',
    presets: Array.from({ length: 3 }, () => Array(8).fill(null)),
    active: 0,
    offense: 'Balanced',
    defense: 'Man-to-man',
  };
}
const columns =
  "u.id,coalesce(u.username_key,'Coach') username,u.favorite_team favorite,coalesce(p.rating,1000) rating,coalesce(p.wins,0) wins,coalesce(p.losses,0) losses,coalesce(p.streak,0) streak,coalesce(p.best,0) best";
const people = ' FROM users u LEFT JOIN arena_profiles p ON u.id=p.id ';
const allowed =
  ' NOT EXISTS (SELECT 1 FROM arena_blocks WHERE (owner=?1 AND target=u.id) OR (owner=u.id AND target=?1)) ';
const matchFields =
  'm.*,u.username_key first_name,v.username_key second_name,pa.avatar_path first_avatar,pb.avatar_path second_avatar';
const matchTables =
  ' FROM arena_matches m JOIN users u ON m.a=u.id JOIN users v ON m.b=v.id LEFT JOIN arena_profiles pa ON pa.id=m.a LEFT JOIN arena_profiles pb ON pb.id=m.b ';
export const matchSQL = 'SELECT ' + matchFields + matchTables;
export class Store {
  constructor(db) {
    this.db = db;
  }
  stmt(sql, ...args) {
    return this.db.prepare(sql).bind(...args);
  }
  async all(...a) {
    return (await this.stmt(...a).all()).results;
  }
  one(...a) {
    return this.stmt(...a).first();
  }
  run(...a) {
    return this.stmt(...a).run();
  }
  batch(entries) {
    return this.db.batch(entries.map((a) => this.stmt(...a)));
  }
  async user(id) {
    const u = await this.one(
      'SELECT ' + columns + ',p.team,p.avatar_path avatar' + people + ' WHERE u.id=?',
      id
    );
    check(u, 'Coach unavailable.');
    u.team = u.team ? JSON.parse(u.team) : defaultTeam(u);
    return u;
  }
  async relation(id, to) {
    const block = await this.one(
      'SELECT owner FROM arena_blocks WHERE owner=?1 AND target=?2 OR owner=?2 AND target=?1',
      id,
      to
    );
    if (block) return block.owner === id ? 'blocked' : 'hidden';
    const row = await this.one(
      'SELECT * FROM arena_links WHERE sender=?1 AND recipient=?2 OR sender=?2 AND recipient=?1',
      id,
      to
    );
    return row ? (row.accepted ? 'friend' : row.sender === id ? 'outgoing' : 'incoming') : 'none';
  }
  async social(id, to, action, requestedAt) {
    check(typeof to === 'string' && to !== id, 'Choose another coach.');
    const clear = [
      'DELETE FROM arena_links WHERE (sender=?1 AND recipient=?2) OR (sender=?2 AND recipient=?1)',
      id,
      to,
    ];
    const invites = [
      'DELETE FROM arena_challenges WHERE (sender=?1 AND recipient=?2) OR (sender=?2 AND recipient=?1)',
      id,
      to,
    ];
    if (action === 'block')
      return this.batch([
        clear,
        invites,
        ['INSERT OR IGNORE INTO arena_blocks VALUES(?,?)', id, to],
      ]);
    if (action === 'unblock')
      return this.run('DELETE FROM arena_blocks WHERE owner=? AND target=?', id, to);
    if (action === 'add') {
      // The unique unordered pair also guards simultaneous cross-requests.
      const result = await this.run(
        'INSERT OR IGNORE INTO arena_links(sender,recipient,requested_at) SELECT ?1,u.id,?3 FROM users u WHERE u.id=?2 AND u.username_key IS NOT NULL AND ' +
          allowed,
        id,
        to,
        Date.now()
      );
      check(result.meta.changes, 'Request unavailable or already sent.');
      return;
    }
    const stale = 'This request is no longer available.';
    if (action === 'remove') {
      const [result] = await this.batch([
        [
          'DELETE FROM arena_links WHERE accepted=1 AND ((sender=?1 AND recipient=?2) OR (sender=?2 AND recipient=?1))',
          id,
          to,
        ],
        invites,
      ]);
      check(result.meta.changes, 'This friendship is no longer active.');
      return;
    }
    check(['accept', 'decline', 'cancel'].includes(action));
    // Direction, state and (for current clients) generation must all match in one write.
    const update =
      action === 'accept' ? 'UPDATE arena_links SET accepted=1' : 'DELETE FROM arena_links';
    const pair = action === 'cancel' ? [id, to] : [to, id];
    const version = requestedAt === undefined ? '' : ' AND requested_at IS ?';
    if (version) {
      check(requestedAt === null || Number.isSafeInteger(requestedAt), stale);
      pair.push(requestedAt);
    }
    const result = await this.run(
      update + ' WHERE sender=? AND recipient=? AND accepted=0' + version,
      ...pair
    );
    check(result.meta.changes, stale);
  }
  async contacts(id) {
    return this.all(
      'SELECT ' +
        columns +
        ',' +
        publicFields +
        ',l.rel relation,l.requested_at requestedAt' +
        people +
        `JOIN (
 SELECT recipient uid,CASE accepted WHEN 1 THEN 'friend' ELSE 'outgoing' END rel,requested_at FROM arena_links WHERE sender=?1
 UNION ALL SELECT sender,CASE accepted WHEN 1 THEN 'friend' ELSE 'incoming' END,requested_at FROM arena_links WHERE recipient=?1
 UNION ALL SELECT target,'blocked',null FROM arena_blocks WHERE owner=?1) l ON l.uid=u.id ORDER BY username`,
      id
    );
  }
  search(id, raw, exact = false) {
    const q = searchTerm(raw);
    check(q, 'Use letters and numbers in the username.');
    return findUsers(this, id, q, exact);
  }
  seat(id) {
    return this.one('SELECT room FROM arena_seats WHERE user_id=?', id);
  }
  async invite(id, to, settings) {
    check((await this.relation(id, to)) === 'friend', 'Challenge an existing friend.');
    check(!(await this.seat(id)) && !(await this.seat(to)), 'A coach already has a game.');
    await this.run('DELETE FROM arena_challenges WHERE expires<=?', Date.now());
    const r = await this.run(
      'INSERT OR IGNORE INTO arena_challenges VALUES(?,?,?,?,?)',
      crypto.randomUUID(),
      id,
      to,
      JSON.stringify(settings),
      Date.now() + 60000
    );
    check(r.meta.changes, 'An invitation is already open.');
  }
  async invites(id) {
    const rows = await this.all(
      'SELECT ' +
        columns +
        ',' +
        publicFields +
        ',c.id invitation,c.settings,c.expires,c.recipient' +
        people +
        ' JOIN arena_challenges c ON u.id=CASE WHEN c.sender=?1 THEN c.recipient ELSE c.sender END WHERE (c.sender=?1 OR c.recipient=?1) AND expires>?2',
      id,
      Date.now()
    );
    return rows.map(({ invitation, settings, expires, recipient, ...user }) => ({
      id: invitation,
      user,
      incoming: id === recipient,
      settings: JSON.parse(settings),
      expires,
    }));
  }
  async reserve(a, b, s) {
    check(a !== b);
    const id = crypto.randomUUID();
    await this.batch([
      ['INSERT OR IGNORE INTO arena_profiles(id) VALUES(?),(?)', a, b],
      [
        'INSERT INTO arena_matches(id,a,b,settings,phase,created) VALUES(?,?,?,?,?,?)',
        id,
        a,
        b,
        JSON.stringify(s),
        'lobby',
        Date.now(),
      ],
      ['INSERT INTO arena_seats VALUES(?,?),(?,?)', a, id, b, id],
      ['DELETE FROM arena_challenges WHERE sender IN (?1,?2) OR recipient IN (?1,?2)', a, b],
    ]);
    return id;
  }
  match(id) {
    return this.one(matchSQL + ' WHERE m.id=?', id);
  }
  async blocked(id) {
    const blocked = new Set(
      (await this.all('SELECT owner,target FROM arena_blocks WHERE owner=?1 OR target=?1', id)).map(
        (x) => (x.owner === id ? x.target : x.owner)
      )
    );
    return blocked;
  }
  permitted(row, id, friends, blocked) {
    if (row.a === id || row.b === id) return true;
    if (blocked.has(row.a) || blocked.has(row.b)) return false;
    const { watch } = JSON.parse(row.settings);
    return (
      watch === 'Everyone' || (watch === 'Friends' && (friends.has(row.a) || friends.has(row.b)))
    );
  }
  async visible(row, id) {
    if (!row) return false;
    if (row.a === id || row.b === id) return true;
    const { watch } = JSON.parse(row.settings);
    if (watch === 'Private') return false;
    const rel = await Promise.all([this.relation(id, row.a), this.relation(id, row.b)]);
    return (
      rel.every((r) => !['blocked', 'hidden'].includes(r)) &&
      (watch === 'Everyone' || rel.includes('friend'))
    );
  }
  summary(row, can = true) {
    const { format, ranked } = JSON.parse(row.settings);
    return {
      id: row.id,
      avatars: [row.first_avatar, row.second_avatar],
      names: [row.first_name || 'Coach', row.second_name || 'Coach'],
      score: JSON.parse(row.score),
      finished: row.finished,
      format,
      ranked,
      replay: !!row.replay && can,
    };
  }
  async history(id, to, page = 0, n = 20) {
    check(!['hidden', 'blocked'].includes(await this.relation(id, to)));
    const rows = await this.all(
      matchSQL +
        ' WHERE (m.a=?1 OR m.b=?1) AND m.finished IS NOT NULL ORDER BY m.finished DESC LIMIT ?2 OFFSET ?3',
      to,
      n + 1,
      page * n
    );
    const contacts = await this.contacts(id);
    const permitted = new Set(contacts.filter((u) => u.relation === 'friend').map((u) => u.id));
    const blocked = await this.blocked(id);
    const items = rows.slice(0, n).filter((m) => ![m.a, m.b].some((x) => blocked.has(x)));
    return {
      rows: items.map((m) => this.summary(m, this.permitted(m, id, permitted, blocked))),
      more: rows.length > n,
      page,
    };
  }
  async historyPage(id, to, { page, filter = 'all', query = '' }) {
    check(
      ['all', 'wins', 'losses'].includes(filter) && typeof query === 'string' && query.length <= 80
    );
    if (id !== to) check(!['hidden', 'blocked'].includes(await this.relation(id, to)));
    const size = 20;
    // Rank visible finals first. Keep the latest outside the search, counts and
    // page window. Only expand the selected games into profiles and box scores.
    const games = await this.all(
      `WITH finals AS (
        SELECT m.id, w.coach winner, w.coach=?2 won, u.username_key opponent,
               row_number() OVER (ORDER BY m.finished DESC, m.id DESC) position
        FROM arena_matches m
        JOIN users u ON u.id=CASE WHEN m.a=?2 THEN m.b ELSE m.a END
        JOIN arena_results w ON w.match_id=m.id AND w.won=1 AND w.coach IN (m.a,m.b)
        WHERE (m.a=?2 OR m.b=?2) AND m.phase='finished' AND m.finished IS NOT NULL
          AND json_array_length(m.score)=2 AND json_type(m.score,'$[0]')='integer'
          AND json_type(m.score,'$[1]')='integer' AND ${allowed}
      ), filtered AS (
        SELECT * FROM finals WHERE position>1 AND (?3='all' OR won=(?3='wins'))
          AND instr(lower(opponent),?4)>0
      ), totals AS (
        SELECT count(*) games, coalesce(sum(won),0) wins,
          (SELECT count(*) FROM filtered) matches FROM finals WHERE position>1
      ), selected AS (
        SELECT * FROM finals WHERE position=1
        UNION ALL SELECT * FROM (
          SELECT * FROM filtered ORDER BY position LIMIT ?5
          OFFSET (SELECT min(?6, max(0,(matches-1)/?5))*?5 FROM totals)
        )
      )
      SELECT ${matchFields}, s.winner, totals.*, r.box, r.awards ${matchTables}
      JOIN selected s ON s.id=m.id JOIN arena_results r ON r.match_id=m.id AND r.coach=s.winner
      CROSS JOIN totals ORDER BY s.position`,
      id,
      to,
      filter,
      query.trim().toLowerCase(),
      size,
      page
    );
    const friends = new Set(
      id === to
        ? []
        : (await this.contacts(id)).filter((u) => u.relation === 'friend').map((u) => u.id)
    );
    const { games: all = 0, wins = 0, matches = 0 } = games[0] || {};
    const pages = Math.ceil(matches / size);
    const [latest, ...rows] = games.map((row) => {
      const { minutes, overtime } = JSON.parse(row.settings);
      // Five players accrue a second each per game second, including in old
      // archives. Recover the exact OT count without downloading R2 replays.
      const seconds = JSON.parse(row.box).reduce((sum, player) => sum + player.sec, 0) / 5;
      const periods = (seconds / 60 - 4 * minutes) / overtime;
      return {
        ...this.summary(row, this.permitted(row, id, friends, new Set())),
        ids: [row.a, row.b],
        winnerId: row.winner,
        phase: row.phase,
        overtime:
          Number.isInteger(periods) && periods > 0
            ? periods
            : Number(JSON.parse(row.awards).includes('Overtime win')),
      };
    });
    return {
      latest,
      rows,
      counts: { all, wins, losses: all - wins },
      page: Math.min(page, Math.max(0, pages - 1)),
      pages,
    };
  }
  async board(id, scope, page = 0, n = 20) {
    check(['Global', 'Friends', 'Weekly', 'Season'].includes(scope));
    const since =
      scope === 'Weekly' ? Date.now() - 7 * 86400000 : scope === 'Season' ? seasonStart() : null;
    const group =
      scope === 'Friends'
        ? ' AND (u.id=?1 OR EXISTS(SELECT 1 FROM arena_links WHERE accepted=1 AND ((sender=?1 AND recipient=u.id) OR (recipient=?1 AND sender=u.id))))'
        : '';
    const rows = await this.all(
      'SELECT ' +
        columns +
        ',p.avatar_path avatar' +
        (since ? ',r.delta' : '') +
        people +
        (since
          ? ' JOIN (SELECT coach,SUM(delta) delta FROM arena_results WHERE at>=?4 GROUP BY coach) r ON r.coach=u.id '
          : '') +
        ' WHERE p.entered_arena=1 AND ' +
        allowed +
        group +
        ' ORDER BY ' +
        (since ? 'delta DESC,' : '') +
        'rating DESC,u.id LIMIT ?2 OFFSET ?3',
      id,
      n + 1,
      page * n,
      ...(since ? [since] : [])
    );
    return { rows: rows.slice(0, n), more: rows.length > n, page };
  }
  async place(u) {
    return (
      1 +
      (
        await this.one(
          'SELECT count(*) n FROM arena_profiles WHERE entered_arena=1 AND (rating>?1 OR rating=?1 AND id<?2)',
          u.rating,
          u.id
        )
      ).n
    );
  }
  async profile(id, to) {
    const relation = await this.relation(id, to);
    check(!['hidden', 'blocked'].includes(relation));
    const { team, ...user } = await this.user(to);
    const [stats, rows, mutual, recent, place] = await Promise.all([
      this.one(
        `SELECT round(avg(points),1) ppg,round(avg(allowed),1) allowed,sum(CASE WHEN at>=?2 THEN won ELSE 0 END) sw,sum(CASE WHEN at>=?2 THEN 1-won ELSE 0 END) sl,
 sum(CASE WHEN a=?3 OR b=?3 THEN won ELSE 0 END) w,sum(CASE WHEN a=?3 OR b=?3 THEN 1-won ELSE 0 END) l
 FROM arena_results JOIN arena_matches ON match_id=id WHERE coach=?1`,
        to,
        seasonStart(),
        id
      ),
      this.all(
        "SELECT offense,defense,rating,awards,json_extract(settings,'$.ranked') ranked FROM arena_results JOIN arena_matches ON match_id=id WHERE coach=? ORDER BY at DESC LIMIT 50",
        to
      ),
      this.all(
        `WITH pairs AS (SELECT sender a,recipient b FROM arena_links WHERE accepted=1 UNION ALL SELECT recipient,sender FROM arena_links WHERE accepted=1)
 SELECT username_key name FROM users JOIN pairs x ON x.b=users.id JOIN pairs y ON y.b=x.b WHERE x.a=? AND y.a=? LIMIT 50`,
        id,
        to
      ),
      this.history(id, to, 0, 4),
      this.place(user),
    ]);
    const favorite = (k) =>
      rows
        .map((r) => r[k])
        .sort(
          (a, b) => rows.filter((r) => r[k] === b).length - rows.filter((r) => r[k] === a).length
        )[0];
    return {
      user: { ...user, relation },
      ...stats,
      place,
      offense: favorite('offense'),
      defense: favorite('defense'),
      h2h: id === to ? '—' : (stats.w || 0) + '–' + (stats.l || 0),
      season: (stats.sw || 0) + '–' + (stats.sl || 0),
      mutual: id === to ? [] : mutual.map((m) => m.name),
      ratings: rows
        .filter((r) => r.ranked)
        .slice(0, 10)
        .reverse()
        .map((r) => r.rating),
      awards: [...new Set(rows.flatMap((r) => JSON.parse(r.awards)))],
      recent: recent.rows,
    };
  }
  async cancel(id) {
    await this.run('DELETE FROM arena_matches WHERE id=? AND finished IS NULL', id);
  }
  async finish(room, path) {
    const { id, teams, score } = room,
      at = Date.now();
    const queries = [
      [
        'UPDATE arena_matches SET finished=?,score=?,phase=?,replay=? WHERE id=? AND finished IS NULL',
        at,
        JSON.stringify(score),
        'finished',
        path,
        id,
      ],
    ];
    teams.forEach((t, i) => {
      const won = Number(score[i] > score[1 - i]),
        delta = room.delta[i];
      const awards = [
        ...(won ? ['Game winner'] : []),
        ...(won && score[i] - score[1 - i] >= 20 ? ['20-point win'] : []),
        ...(won && room.frame?.q > 4 ? ['Overtime win'] : []),
      ];
      queries.push([
        'INSERT OR IGNORE INTO arena_results VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
        id,
        t.user.id,
        at,
        won,
        score[i],
        score[1 - i],
        t.tactics.offense,
        t.tactics.defense,
        t.user.rating + delta,
        delta,
        JSON.stringify(t.box),
        JSON.stringify(awards),
      ]);
    });
    queries.push(['DELETE FROM arena_seats WHERE room=?', id]);
    await this.batch(queries);
  }
}
function seasonStart() {
  const d = new Date();
  return Date.UTC(d.getUTCFullYear() - Number(d.getUTCMonth() < 9), 9, 1);
}
