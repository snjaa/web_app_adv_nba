export let ReplayMotion;
/* Event-based illustration: only event locations, participants and outcomes are recorded.
   Paths, spacing, pass timing and ball trajectories are explanatory estimates. */
(() => {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = (t) => {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  };
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const seconds = (e) => {
    const p = String(e?.clock_decimal || e?.clock || '').split(':');
    return p.length === 2 ? Number(p[0]) * 60 + Number(p[1]) : NaN;
  };
  const location = (e) => {
    const l = e?.location;
    return l &&
      Number.isFinite(l.coord_x) &&
      Number.isFinite(l.coord_y) &&
      l.coord_x >= 0 &&
      l.coord_x <= 1128 &&
      l.coord_y >= 0 &&
      l.coord_y <= 600
      ? { x: (l.coord_x / 1128) * 100, y: (l.coord_y / 600) * 100 }
      : null;
  };
  function plan(events, index, game, players, previous) {
    const e = events[index],
      prev = events[index - 1],
      stats = e.statistics || [],
      shot = stats.find((s) => ['fieldgoal', 'freethrow'].includes(s.type));
    const type = e.event_type || '',
      kind = shot
        ? shot.made
          ? 'made'
          : 'miss'
        : /stoppage/.test(type)
          ? 'stoppage'
          : /opentip|jumpball/.test(type)
            ? 'jumpball'
            : CourtStudio.classify(e).kind;
    const priority = shot
      ? [shot]
      : stats.filter(
          (s) =>
            s.type ===
            {
              rebound: 'rebound',
              foul: 'personalfoul',
              steal: 'steal',
              block: 'block',
              turnover: 'turnover',
            }[kind]
        );
    const action = priority.find((s) => s.player) || stats.find((s) => s.player),
      actor = action?.player?.id;
    const assist = stats.find((s) => s.type === 'assist')?.player?.id,
      block = stats.find((s) => s.type === 'block')?.player?.id;
    const team = action?.team?.id || e.attribution?.id;
    let basket = ['left', 'right'].includes(e.attribution?.team_basket)
      ? e.attribution.team_basket
      : null;
    // A rebound team's attacking basket is not necessarily the basket of the missed shot.
    if (kind === 'rebound') {
      basket = null;
      for (let j = index - 1; j >= 0 && j >= index - 5; j--) {
        const v = events[j];
        if (v.periodSequence !== e.periodSequence) break;
        if ((v.statistics || []).some((s) => ['fieldgoal', 'freethrow'].includes(s.type))) {
          basket = v.attribution?.team_basket || null;
          break;
        }
      }
    }
    const dead = [
      'foul',
      'timeout',
      'injury',
      'review',
      'break',
      'substitution',
      'violation',
      'stoppage',
      'event',
    ].includes(kind);
    const gap =
      prev && prev.periodSequence === e.periodSequence
        ? Math.max(0, seconds(prev) - seconds(e))
        : 0;
    const duration = dead
      ? 2400
      : shot
        ? clamp(4200 + (Number.isFinite(gap) ? gap : 0) * 100, 4800, 7000)
        : 3600;
    const loc = location(e),
      right = basket === 'right',
      hoop = basket ? { x: right ? 94.4 : 5.6, y: 50 } : null;
    const targets = new Map();
    for (const side of ['home', 'away']) {
      const sidePlayers = players
        .filter((p) => p.side === side)
        .sort((a, b) => a.id.localeCompare(b.id));
      sidePlayers.forEach((p, j) => {
        let x, y;
        if (!basket || dead) {
          x = side === 'home' ? [40, 28, 18, 35, 20][j] : [60, 72, 82, 65, 80][j];
          y = [50, 20, 75, 80, 40][j];
        } else {
          const own = game[side]?.id === team;
          x = (own ? [68, 75, 77, 88, 91] : [73, 80, 82, 90, 87])[j];
          y = (own ? [50, 16, 84, 32, 68] : [48, 24, 76, 40, 60])[j];
          if (!right) x = 100 - x;
        }
        if (p.id === actor && loc) {
          x = loc.x;
          y = loc.y;
        }
        if (p.id === actor && !loc && shot?.type === 'freethrow' && basket) {
          x = right ? 80 : 20;
          y = 50;
        }
        targets.set(
          p.id,
          dead && previous?.e.periodSequence === e.periodSequence && previous.targets.has(p.id)
            ? { ...previous.targets.get(p.id) }
            : { x: clamp(x, 3, 97), y: clamp(y, 5, 95) }
        );
      });
    }
    return {
      e,
      kind,
      shot,
      actor,
      assist,
      block,
      team,
      basket,
      hoop,
      location: loc,
      targets,
      dead,
      gap: Number.isFinite(gap) ? gap : 0,
      duration,
    };
  }
  function sample(scene, previous, t) {
    t = clamp(t);
    const positions = new Map();
    let i = 0;
    for (const [id, to] of scene.targets) {
      const from = previous?.targets.get(id) || to;
      const phase = scene.dead
        ? 1
        : ease(t / (scene.shot?.type === 'freethrow' ? 0.25 : 0.42) - (i++ % 3) * 0.025);
      const p =
        scene.dead && previous?.e.periodSequence === scene.e.periodSequence
          ? { ...from }
          : mix(from, to, phase);
      // A gentle curved route avoids rigid synchronized sliding; endpoints remain fixed.
      if (!scene.dead) {
        p.y +=
          Math.sin(Math.PI * phase) *
          ((i % 2 ? 1 : -1) * Math.min(3, Math.abs(to.x - from.x) * 0.06));
      }
      positions.set(id, p);
    }
    const source = positions.get(scene.actor) || scene.location,
      assist = positions.get(scene.assist);
    let ball = null,
      trail = '',
      phase = scene.dead
        ? 'Тоглолт зогссон'
        : t < 0.42
          ? 'Байрлалд шилжих · тооцоолсон'
          : 'Үйл явдлын дүрслэл',
      owner = null;
    const result = t >= 0.84;
    if (scene.shot && source) {
      if (t < 0.42) {
        ball = { ...source };
        owner = scene.actor;
        if (assist) {
          ball = { ...assist };
          owner = scene.assist;
        }
        phase = 'Шидэлтийн өмнөх байрлал · тооцоолсон';
      } else if (assist && t < 0.56) {
        const f = ease((t - 0.42) / 0.14);
        ball = mix(assist, source, f);
        phase = 'Бүртгэгдсэн дамжуулалт · зам нь тооцоолсон';
        trail = `M${assist.x} ${assist.y} L${source.x} ${source.y}`;
      } else if (t < 0.58) {
        ball = { ...source };
        owner = scene.actor;
        phase = 'Шидэлтэд бэлдэх';
      } else if (scene.block) {
        const f = clamp((t - 0.58) / 0.26);
        const end = { x: source.x + (scene.basket === 'right' ? 5 : -5), y: source.y + 8 };
        ball = mix(source, end, f);
        ball.y -= Math.sin(f * Math.PI) * 9;
        phase = 'Хаалт · бөмбөгний чиглэл тооцоолсон';
      } else if (scene.hoop) {
        const f = clamp((t - 0.58) / 0.26);
        ball = mix(source, scene.hoop, f);
        ball.y -= Math.sin(f * Math.PI) * 15;
        phase = 'Шидэлт · нисэлтийн зам тооцоолсон';
        trail = `M${source.x} ${source.y} Q${(source.x + scene.hoop.x) / 2} ${Math.min(source.y, scene.hoop.y) - 30} ${scene.hoop.x} ${scene.hoop.y}`;
        if (result) {
          const f = ease((t - 0.84) / 0.16);
          ball = {
            x: scene.hoop.x + (scene.shot.made ? 0 : (scene.basket === 'right' ? -7 : 7) * f),
            y: 50 + (scene.shot.made ? 4 : 9) * f,
          };
        }
      } else {
        ball = { ...source };
        phase = 'Шидэлт · сагсны чиглэл тодорхойгүй';
      }
    } else if (scene.kind === 'rebound' && source) {
      const start =
        previous?.shot && !previous.shot.made && scene.hoop
          ? { x: scene.hoop.x + (scene.basket === 'right' ? -7 : 7), y: 59 }
          : scene.hoop || source;
      ball = mix(start, source, ease((t - 0.25) / 0.59));
      phase = 'Самбараас бөмбөг авах';
      if (result) owner = scene.actor;
    } else if (!scene.dead && source) {
      ball = { ...source };
      owner = scene.actor;
    }
    // Dribble is illustrative only before a shot; stopped plays never invent possession.
    if (ball && owner && scene.shot && t < 0.42) ball.y += 1.8 + Math.abs(Math.sin(t * 48)) * 2;
    if (result) phase = 'Бүртгэгдсэн үр дүн';
    return { positions, ball, trail, phase, result, owner };
  }
  window.ReplayMotion = ReplayMotion = { plan, sample, location, seconds };
})();
