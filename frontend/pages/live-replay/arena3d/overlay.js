import { pi, ta, sin, cos, sub, dot, clamp } from './math.js';

// Decorations are projected from world space. The ball and bodies remain depth-tested meshes.
export function overlay(canvas, g, ui) {
  const ctx = canvas.getContext('2d'),
    dots = [],
    targets = [],
    boxes = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function hit(x, y) {
    for (const p of targets) {
      if (p.label && Math.abs(x - p.label.x) < p.label.w / 2 && Math.abs(y - p.label.y) < 11)
        return p.id;
      const d = sub([x, y, 0], [p.x, p.y, 0]),
        t = clamp((d[0] * p.dx + d[1] * p.dy) / (p.dx * p.dx + p.dy * p.dy || 1));
      if (Math.hypot(d[0] - t * p.dx, d[1] - t * p.dy) < p.r) return p.id;
    }
  }
  function dot(x, y, r, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, ta);
    ctx.fill();
  }
  function line(pts, color, width = 1) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const p of pts) ctx.lineTo(p[0], p[1]);
    ctx.stroke();
  }
  function effect(key, color, p, t, n, fade) {
    const { x, y, r } = p;
    ctx.save();
    ctx.translate(x, y);
    const k = clamp(r / 13, 0.61, 1.6);
    ctx.globalAlpha = fade;
    ctx.scale(k, k);
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    if (key === 'crown') {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [x, y] of [
        [-11, -17],
        [-12, -28],
        [-5, -22],
        [0, -31],
        [5, -22],
        [12, -28],
        [11, -17],
      ])
        ctx.lineTo(x, y);
      ctx.fill();
    } else if (key === 'fire' || key === 'drops' || key === 'ice') {
      for (let j = 0; j < n; j++) {
        const u = (j / n + t * (key === 'fire' ? 1.7 : 0.86)) % 1,
          a = j * 4.13;
        ctx.globalAlpha = fade * sin(pi * u);
        const x = cos(a + u) * 17,
          y = key === 'fire' ? -u * 25 + 6 : 8 + u * 27;
        if (key === 'fire') {
          ctx.fillStyle = j % 2 ? '#ff6127' : '#ffd04d';
          ctx.beginPath();
          ctx.moveTo(x - 3, y + 4);
          ctx.quadraticCurveTo(x - 5, y - 2, x + 3, y - 11);
          ctx.quadraticCurveTo(x + 8, y + 5, x - 3, y + 4);
          ctx.fill();
        } else if (key === 'ice') {
          line(
            [
              [x - 3, y],
              [x + 3, y],
            ],
            color
          );
          line(
            [
              [x, y - 3],
              [x, y + 3],
            ],
            '#fff'
          );
        } else dot(x, y, 2, color);
      }
    } else if (key === 'bolt') {
      for (let s of [-1, 1])
        line(
          [
            [s * 14, 1],
            [s * (19 + sin(t * 16) * 3), -9],
            [s * 15, -8],
            [s * 21, -19],
          ],
          color,
          2
        );
    } else if (key === 'glass') {
      for (let j = 0; j < 5; j++)
        dot(
          17 * cos(t * 4 + j * 1.26),
          -13 + 5 * sin(t * 4 + j * 1.26),
          2,
          j % 2 ? '#ffe098' : color
        );
    } else {
      ctx.globalAlpha = fade * (0.6 + 0.3 * sin(t * 6));
      ctx.beginPath();
      ctx.ellipse(0, 20, 21, 29, 0, 0, ta);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
  function draw(cam, sc, s, heads, hover, W, H, opt, level, sample) {
    const { screen } = cam,
      dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const ball = screen(sc.ball),
      rim = screen(sc.hoop);
    const avoid = (p, r) => boxes.push({ x: p[0], y: p[1], w: r * 2, h: r * 2 });
    targets.length = boxes.length = dots.length = 0;
    avoid(ball, Math.max(9, ball[3] * 0.72));
    avoid(rim, Math.max(10, rim[3]));
    const mini = W < 610,
      tactical = ui.camera === 2;
    const fxTime = reduced.matches ? 0 : s.time;
    const tracks =
      (ui.trails && tactical) ||
      ui.focus ||
      (ui.fx && [...ui.effects.values()].some((a) => a.active.some((f) => f.key === 'bolt')));
    if (tracks)
      for (let k = 1; k <= 8; k++) {
        const t = s.time - k * 0.09;
        if (t <= s.e.t) break;
        dots.push(sample(t));
      }
    if (tactical && ui.assign)
      for (let i = 0; i < 5; i++) {
        const f = s.e.segment?.frame,
          off = (f?.a ?? 0) * 5,
          guard = f?.assign[i] ?? i;
        line(
          [screen(sc.players[off + i].p), screen(sc.players[5 - off + guard].p)],
          '#182e57ad',
          1.5
        );
      }
    if (tactical && ui.space)
      for (const a of sc.players) {
        const p = screen(a.p);
        dot(p[0], p[1], p[3] * 4, '#ffffff47');
      }
    if (tactical && sc.path.length === 2) {
      ctx.setLineDash([4, 6]);
      line(sc.path.map(screen), '#ffffffd9', 2);
      ctx.setLineDash([]);
    }
    if (tactical && ui.shots) {
      for (let j = s.e.i; j >= 0 && j > s.e.i - 18; j--) {
        const e = g.events[j];
        if (!e.shot || !e.xy || e.q !== s.e.q || (ui.focus && ui.focus !== e.actor)) continue;
        const p = screen([e.xy[0], 0.02, e.xy[1] - 25]);
        ctx.strokeStyle = e.shot.made ? '#02714e' : '#712230';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p[0], p[1], 4, 0, ta);
        ctx.stroke();
        if (e.shot.made) dot(p[0], p[1], 2, '#ffffff');
      }
    }
    if (ui.shots && sc.path.length > 2) {
      const release = screen(sc.path[0]);
      dot(release[0], release[1], 3, '#fffbc6b3');
      sc.path.slice(0, -1).forEach((v, j) => {
        const p = screen(v);
        dot(
          p[0],
          p[1],
          clamp(p[3] * 0.125, 0.85, 3),
          'rgba(255,253,216,' + (0.23 + j * 0.03) + ')'
        );
      });
    }
    if (ui.shots && sc.impact >= 0 && sc.impact < 0.34 && !reduced.matches) {
      const p = screen([sc.side === 1 ? 5.25 : 88.75, 10, 0]);
      ctx.shadowBlur = 14;
      ctx.shadowColor = sc.good ? '#42ffaa' : '#ffda67';
      ctx.strokeStyle =
        (sc.good ? 'rgba(80,255,172,' : 'rgba(255,248,186,') + (1 - sc.impact / 0.34) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p[0], p[1], p[3] * (1 + sc.impact * 3), p[3] * 0.57, 0, 0, ta);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    for (let i = 0; i < 10; i++) {
      if (!heads[i]) continue;
      const id = s.e.line[i],
        club = g.clubs[+(i >= 5)],
        actor = sc.players[i],
        a = screen(heads[i]),
        b = screen(actor.p);
      const effects = ui.fx ? ui.effects.get(id)?.active || [] : [];
      const bolt =
        effects &&
        effects.find((f) => f.key === 'bolt') &&
        s.e.assist?.id === id &&
        s.time - s.e.t < 1.2;
      const focused = id === ui.focus,
        over = hover === id;
      if (dots.length && (focused || bolt || (ui.trails && tactical))) {
        line(
          [b, ...dots.map((d) => screen(d[i]))],
          bolt ? bolt.color : focused ? '#ffffffcc' : club.primary + 'ba',
          bolt ? 3 : 2
        );
      }
      if (a[2] < 0.2) continue;
      const p = {
        x: a[0],
        y: a[1],
        z: a[2],
        dx: b[0] - a[0],
        dy: b[1] - a[1],
        r: clamp(a[3] * 0.91, mini ? 10 : 8, 44),
        i,
        id,
        focused,
        over,
        priority: over ? 4 : focused ? 3 : sc.handler === i ? 2 : 1,
        club,
      };
      targets.push(p);
      avoid(a, Math.max(5, p.r * 0.77));
      if (!tactical) avoid([p.x + p.dx * 0.34, p.y + p.dy * 0.34], p.r);
      if (over || focused) {
        ctx.save();
        ctx.strokeStyle = over ? '#ffffff91' : '#ffef9752';
        ctx.lineWidth = p.r * 2.28;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(b[0], b[1] - p.r);
        ctx.globalAlpha = 0.27;
        ctx.stroke();
        ctx.restore();
      }
      if (effects)
        for (const f of effects.slice(0, 2)) {
          const dt = s.time - s.e.t;
          const impact =
            dt < 0.47 &&
            s.e.statistics.some(
              (v) =>
                v.player?.id === id &&
                ((f.key === 'shield' && ['steal', 'block'].includes(v.type)) ||
                  (f.key === 'glass' && v.type === 'rebound'))
            );
          if (f.key === 'fire' || impact) {
            ctx.save();
            ctx.shadowColor = f.color;
            ctx.shadowBlur = 10;
            ctx.strokeStyle = f.color;
            ctx.lineWidth = 2;
            ctx.globalAlpha = impact ? 1 - dt / 0.47 : 0.78;
            ctx.beginPath();
            ctx.ellipse(b[0], b[1], p.r * (1.8 + (impact ? dt * 4 : 0)), p.r * 0.55, 0, 0, ta);
            ctx.stroke();
            ctx.restore();
          }
          if (f.key === 'crown' || f.key === 'fire')
            for (let j = 0; j < 5; j++) {
              const u = (j * 0.2 + fxTime) % 1;
              dot(p.x + cos(j * 2 + u) * p.r * 1.6, p.y - u * 32, 1.5, f.color);
            }
          const since = ui.effects.get(id).times[f.key];
          const fade = reduced.matches || since == null ? 1 : clamp((s.time - since) / 0.25);
          effect(f.key, f.color, p, fxTime, [4, 6, 8, 13][level], fade);
        }
    }
    boxes.push({ x: W - 104, y: H - 25, w: 212, h: 50 });
    if (!mini) boxes.push({ x: 86, y: H - 23, w: 172, h: 46 });
    targets.sort((a, b) => b.priority - a.priority || a.z - b.z);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const font = mini ? 10 : clamp(W * 0.012, 11, 15);
    for (const p of targets) {
      if (p.x < 0 || p.x > W || p.y > H || p.y < 0) continue;
      if (
        !p.over &&
        (!ui.names ||
          (!p.focused && ((mini && p.priority < 2) || (ui.style === 'Compact' && p.priority < 2))))
      )
        continue;
      const player = g.people.get(p.id),
        row = s.rows.get(p.id);
      const label =
        ((g.arena || p.priority > 1 || ui.style === 'Name') && player.jersey_number != null
          ? '#' + player.jersey_number + '  '
          : '') + (player.last_name || player.full_name.split(' ').at(-1));
      const detail = p.over ? row.pts + ' PTS   ' + row.reb + ' REB   ' + row.ast + ' AST' : '';
      ctx.font = '700 ' + font + 'px Manrope, system-ui';
      const w = Math.max(ctx.measureText(label).width, ctx.measureText(detail).width) + 16,
        h = font + 9 + (detail ? font + 6 : 0);
      const x = clamp(p.x, w / 2 + 4, W - w / 2 - 4);
      let y = p.y - p.r - h / 2 - 4;
      const overlaps = () =>
        boxes.some(
          (b) => Math.abs(b.x - x) < (w + b.w) / 2 + 3 && Math.abs(b.y - y) < (b.h + h) / 2 + 2
        );
      if (y < h / 2 + 42 || overlaps()) y = p.y + p.dy + h / 2 + 10;
      if (overlaps() && p.priority > 1) y = p.y - p.r - 1.55 * h - 6;
      if ((y < h / 2 + 40 || y > H - h / 2 - 4 || overlaps()) && !p.focused && !p.over) continue;
      y = clamp(y, 46 + h / 2, H - h / 2 - 5);
      p.label = { x, y, w, h };
      boxes.push(p.label);
      ctx.fillStyle = p.over || p.focused ? '#fcfdff' : '#071322e3';
      ctx.strokeStyle = p.priority > 1 || g.arena ? p.club.tone : '#ffffff50';
      ctx.lineWidth = p.priority > 1 ? 1.6 : 0.8;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - h / 2, w, h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.over || p.focused ? '#101b2c' : '#fff';
      ctx.fillText(label, x, y - (detail ? (font + 6) / 2 : 0));
      if (detail) ctx.fillText(detail, x, y + (font + 6) / 2);
    }
    targets.sort((a, b) => a.z - b.z);
  }
  return { draw, hit };
}
