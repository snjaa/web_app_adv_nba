import { indexGame, stamp, clamp } from '../live-replay/history.js';
import { thresholds } from '../live-replay/performance.js';
import { contrast, readable } from '../../js/core/theme.js';
import { rivals } from './ui.js';

// Both sides may draft the same NBA player or choose the same abbreviation.
// Keep seat identity separate from the NBA ID used for portraits.
const shapes = {
  Bolt: 'M38 8 15 36h14l-4 21 24-31H34Z',
  Crown: 'M12 20 24 30 32 14 40 30 52 20 46 43H18ZM19 46H45V50H19Z',
  Star: 'M32 10 38 24 53 25 42 35 45 50 32 42 19 50 22 35 11 25 26 24Z',
  Shield: 'M32 12 48 18V32Q48 42 32 51Q16 42 16 32V18ZM32 19V43Q42 36 42 31V22Z',
};
export function emblem(kit) {
  const ink = readable(kit.primary, '#091327', 5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 68"><path d="M32 2 60 9V34Q60 51 32 65Q4 51 4 34V9Z" fill="#091327" stroke="${ink}" stroke-width="3"/><path d="M32 7 55 13V34Q55 48 32 59Q9 48 9 34V13Z" fill="${kit.primary}" opacity=".46"/><path fill-rule="evenodd" fill="${contrast(kit.secondary, kit.primary) > 3 ? kit.secondary : '#fff'}" d="${shapes[kit.emblem] || shapes.Bolt}"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
export function identities(teams) {
  const shirts = rivals(...teams.map((t) => t.kit));
  const tones = teams.map((t) => readable(t.kit.primary, '#151d2e', 5));
  if (contrast(...tones) < 1.5) {
    const variants = [
      readable(teams[1].kit.secondary, '#151d2e', 5),
      '#ffb26c',
      '#6cf6ea',
      '#ca9dff',
      '#91c6ff',
    ];
    const distance = (v) =>
      Math.hypot(
        ...[1, 3, 5].map(
          (i) => parseInt(tones[0].slice(i, i + 2), 16) - parseInt(v.slice(i, i + 2), 16)
        )
      );
    if (distance(tones[1]) < 110)
      tones[1] =
        variants.find((v) => distance(v) > 135) ||
        variants.sort((a, b) => distance(b) - distance(a))[0];
  }
  const same =
    contrast(teams[0].kit.primary, teams[1].kit.primary) < 1.4 &&
    Math.hypot(
      ...[1, 3, 5].map(
        (i) =>
          parseInt(teams[0].kit.primary.slice(i, i + 2), 16) -
          parseInt(teams[1].kit.primary.slice(i, i + 2), 16)
      )
    ) < 90;
  return teams.map(({ kit, roster }, k) => ({
    id: 'seat-' + k,
    arena: true,
    name: kit.name,
    club: kit.name,
    alias: kit.abbr,
    city: kit.abbr + ' / ' + (k ? 'Away' : 'Home'),
    logo: emblem(kit),
    primary: k && same ? tones[1] : kit.primary,
    secondary: kit.secondary,
    marker: shirts[k],
    tone: tones[k],
    number: contrast('#ffffff', shirts[k]) > 4.5 ? '#ffffff' : '#080e19',
    players: roster.map((p, i) => ({
      id: k + '-' + i,
      nbaId: p.id,
      seat: i,
      reference: p.reference,
      full_name: p.name,
      last_name: p.name
        .replace(/ (Jr\.?|Sr\.?|II|III|IV)$/i, '')
        .split(' ')
        .at(-1),
      jersey_number: p.number,
      height: p.height,
      primary_position: p.roles[0],
      starter: i < 5,
      appearance: [...String(p.id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 10, 0),
    })),
  }));
}

// The room compresses regulation time and reserves 900ms per foul shot.
// Keep a full-speed presentation clock for local review and map it to server time.
function segment(frame, start) {
  const main = Math.max(4, frame.elapsed),
    free = 2.4,
    length = frame.duration - 900 * frame.ft.length,
    end = start + main + free * frame.ft.length;
  return {
    frame,
    start,
    end,
    main,
    free,
    at(ms) {
      if (ms >= frame.duration) return end;
      return start + main * clamp(ms / length) + (free * Math.max(0, ms - length)) / 900;
    },
    ms(t) {
      return length * clamp((t - start) / main) + (900 * Math.max(0, t - start - main)) / free;
    },
  };
}
const statNames = { ast: 'assist', to: 'turnover', pf: 'personalfoul', stl: 'steal', blk: 'block' };

export function arenaGame(room) {
  const clubs = identities(room.teams);
  const [away, home] = clubs; // Studio orders its slots left to right, with NBA away first.
  const periods = [],
    segments = [];
  const frames = [...new Map(room.frames.map((f) => [f.seq, f])).values()].sort(
    (a, b) => a.seq - b.seq
  );
  let secondChance = false;
  for (const f of frames) {
    const { a, q } = f,
      team = clubs[a],
      other = clubs[1 - a],
      handler = team.players[f.handler],
      shooter = team.players[f.shooter],
      // Keep the old buzzer/rebound snapshot addressable after the next
      // lineup arrives, even when both have the same game clock.
      seg = segment(f, segments.length ? segments.at(-1).end + 0.001 : 0);
    segments.push(seg);
    if (periods.at(-1)?.sequence !== q) {
      periods.push({ sequence: q, events: [] });
      secondChance = false;
    }
    const events = periods.at(-1).events;
    const priorOdds = segments.at(-2)?.frame.odds ?? room.odds;
    const on = clubs.map((c, k) => ({ players: f.on[k].map((i) => c.players[i]) }));
    function add(time, left, type, description, extras = {}) {
      const event = {
        id: room.id + '/' + f.seq + '/' + events.length,
        sequence: events.length,
        presentationTime: time,
        winProbability: time >= seg.end ? f.odds : priorOdds,
        event_type: type,
        clock: stamp(Math.ceil(left)),
        secondsLeft: left,
        description,
        attribution: team,
        possession: team,
        attackingRight: !a,
        on_court: { away: on[0], home: on[1] },
        segment: seg,
        away_timeouts_remaining: f.timeouts[0],
        home_timeouts_remaining: f.timeouts[1],
        shot_clock: Math.max(0, f.shot - f.start + left),
        ...extras,
      };
      events.push(event);
      return event;
    }
    const sub = f.subs.flatMap((pair, k) =>
      pair
        ? [clubs[k].players[pair[1]].full_name + ' in for ' + clubs[k].players[pair[0]].full_name]
        : []
    );
    add(
      seg.start,
      f.start,
      !events.length ? 'startperiod' : sub.length ? 'substitution' : 'lineup',
      sub.join(' · ') || (!events.length ? 'Opening possession' : 'Possession'),
      {
        possessionStart: true,
        hiddenPlay: events.length > 0 && !sub.length,
      }
    );
    const stats = f.events.flatMap(([k, i, key]) =>
      statNames[key] ? [{ type: statNames[key], team: clubs[k], player: clubs[k].players[i] }] : []
    );
    const attempt = f.events.some((x) => x[2] === 'fga');
    const turnover = stats.some((x) => x.type === 'turnover');
    const foul = stats.some((x) => x.type === 'personalfoul');
    const retained = f.board?.[0] === a || (foul && f.make == null && f.ft.length < 2);
    const next = retained ? team : other;
    const flags = [];
    if (secondChance) flags.push('2ndchance');
    if (f.off === 5) flags.push('fastbreak');
    if (attempt && Math.abs(f.spot[1] - 25) <= 8 && (f.spot[0] <= 19 || f.spot[0] >= 75))
      flags.push('pointsinthepaint');
    if (attempt)
      stats.unshift({
        type: 'fieldgoal',
        team,
        player: shooter,
        made: f.make,
        points: f.points,
        three_point_shot: f.kind === 'Three',
        shot_type: f.kind,
      });
    if (foul && !attempt) stats.unshift({ type: 'fouldrawn', team, player: shooter });
    const note = f.block
      ? 'Blocked by ' + other.players[f.defender].full_name
      : f.steal != null
        ? 'Stolen by ' + other.players[f.steal].full_name
        : f.kind + (attempt ? (f.make ? ' made' : ' missed') : '');
    // A lead change from the line becomes visible on the deciding attempt.
    const winningFT = !f.make && f.moment && f.ft.includes(true) ? f.ft.lastIndexOf(true) : -1;
    const impact = add(
      seg.start + seg.main * 0.87,
      f.start - f.elapsed * 0.87,
      attempt ? 'fieldgoal' : turnover ? 'turnover' : 'personalfoul',
      note +
        (foul && f.make != null ? ' · Shooting foul' : '') +
        (f.shortHanded ? ' · Technical free throw' : '') +
        (f.disqualified != null
          ? ' · Fouled out · ' + other.players[f.disqualified].full_name
          : ''),
      {
        statistics: stats,
        handler: handler.id,
        pass: f.pass,
        highlight: winningFT < 0 ? f.moment : null,
        qualifiers: flags.map((qualifier) => ({ qualifier })),
        location: attempt ? { coord_x: f.spot[0] * 12, coord_y: f.spot[1] * 12 } : null,
        attribution: { id: team.id, team_basket: a ? 'left' : 'right' },
        possession: f.ft.length || f.board ? team : next,
      }
    );
    if (foul && !attempt) impact.actorOverride = shooter.id;
    if (f.ft.length)
      add(seg.start + seg.main, f.end, 'stoppage', 'At the line', {
        hiddenPlay: true,
        shot_clock: null,
      });
    f.ft.forEach((made, i) => {
      const last = i === f.ft.length - 1;
      add(
        seg.start + seg.main + seg.free * (i + 0.87),
        f.end,
        'freethrow',
        'Free throw ' + (i + 1) + ' of ' + f.ft.length + (made ? ' made' : ' missed'),
        {
          shot_clock: null,
          highlight: winningFT === i ? f.moment : null,
          statistics: [{ type: 'freethrow', team, player: shooter, made, shot_type: 'Free throw' }],
          possession: last && !f.board ? next : team,
        }
      );
    });
    const end = {
      away_points: f.after[0],
      home_points: f.after[1],
      possession: next,
      shot_clock: null,
    };
    if (f.board) {
      const [k, i] = f.board,
        rebound_type = k === a ? 'offensive' : 'defensive';
      add(seg.end, f.end, 'rebound', k === a ? 'Offensive rebound' : 'Defensive rebound', {
        ...end,
        attribution: clubs[k],
        statistics: [
          { type: 'rebound', rebound_type, team: clubs[k], player: clubs[k].players[i] },
        ],
      });
    } else
      add(seg.end, f.end, f.end ? 'stoppage' : 'endperiod', f.end ? 'Reset' : 'End of period', {
        ...end,
        hiddenPlay: !!f.end,
      });
    secondChance = retained && (secondChance || !!f.board);
  }
  const { minutes, overtime } = room.settings;
  const fx = thresholds(minutes);
  const game = indexGame(
    { away, home, periods },
    { away, home },
    {},
    { periodSeconds: (q) => 60 * (q > 4 ? overtime : minutes), fx }
  );
  const last = segments.at(-1);
  return {
    ...game,
    arena: true,
    fx,
    segments,
    periodLength: minutes * 60,
    flags: new Set(['pointsinthepaint', 'fastbreak', '2ndchance']),
    edge: (now) => last.at(now - last.frame.t0),
  };
}
