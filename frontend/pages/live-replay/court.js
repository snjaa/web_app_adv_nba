import { markers } from './effects.js';
import { motion, planMotion } from './movement.js';
import { floor, project, dot, text } from './floor.js';
import { period, stamp, clamp } from './history.js';

export function court(canvas, g, ui, select, seek, summary) {
  planMotion(g);
  const c = canvas.getContext('2d'),
    logo = new Image(),
    cache = [],
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fx = markers(canvas, g, ui, select);
  const tooltip = document.createElement('div');
  tooltip.className = 'pf-tooltip';
  tooltip.hidden = true;
  canvas.after(tooltip);
  let hovered, pointer, lastMode;
  let hits = [],
    last,
    shotLayer,
    key;
  canvas.width = 2400;
  canvas.height = 1200;
  logo.onload = () => {
    cache.length = 0;
    if (last) draw(last);
  };
  logo.src = g.clubs[1].logo;
  const tone = (k) => g.clubs[k].tone;
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    const fit = getComputedStyle(canvas).objectFit === 'contain';
    const w = fit ? Math.min(r.width, 2 * r.height) : r.width,
      h = fit ? w / 2 : r.height;
    const x = ((e.clientX - r.left - (r.width - w) / 2) * 1200) / w,
      y = ((e.clientY - r.top - (r.height - h) / 2) * 600) / h;
    const padding = e.pointerType === 'touch' ? Math.max(0, (21 * 1200) / w - 32) : 0;
    let best,
      dist = Infinity;
    for (const item of hits) {
      const d = Math.hypot(item.x - x, item.y - y);
      if (d < item.r + padding && d < dist) {
        best = item;
        dist = d;
      }
    }
    return best;
  }
  function hover(event) {
    pointer = event;
    const h = event && hit(event);
    canvas.title = h?.event ? h.tip : '';
    canvas.style.cursor = h ? 'pointer' : 'default';
    if (hovered === h?.id) return;
    hovered = h?.id;
    if (last) draw(last);
  }
  canvas.onpointermove = (e) => {
    if (e.pointerType !== 'touch') hover(e);
  };
  canvas.onpointerleave = () => hover(null);
  function showTip(s) {
    const h = hovered && hits.find((n) => n.id === hovered);
    tooltip.hidden = !h;
    if (!h) return;
    const a = s.rows.get(hovered);
    const msg = g.people.get(hovered).unknown
      ? h.tip
      : h.tip + ' · ' + a.pts + ' PTS　' + a.reb + ' REB　' + a.ast + ' AST';
    if (tooltip.textContent !== msg) tooltip.textContent = msg;
    const box = canvas.parentElement.getBoundingClientRect();
    tooltip.style.left =
      clamp(
        pointer.clientX - box.left - tooltip.offsetWidth / 2,
        3,
        box.width - tooltip.offsetWidth - 3
      ) + 'px';
    const y = pointer.clientY - box.top;
    tooltip.style.top = (y > 96 ? y - 82 : y + 40) + 'px';
  }
  canvas.onclick = (e) => {
    const h = hit(e);
    if (h) h.event ? seek(h.event.t) : select(h.id);
  };
  function heat(s) {
    const signature = [s.e.i, ui.focus, ...ui.map].join(':');
    if (key !== signature) {
      key = signature;
      hits = [];
      const [team, q, type, result] = ui.map;
      const shots = g.events.filter(
        (e) =>
          e.i <= s.e.i &&
          e.shot?.type === 'fieldgoal' &&
          e.xy &&
          (!ui.focus || ui.focus === e.actor) &&
          (!team || +team === e.k) &&
          (!q || +q === e.q) &&
          (!type || e.shot.shot_type === type) &&
          (!result || result === (e.shot.made ? 'Made' : 'Missed'))
      );
      shotLayer = document.createElement('canvas');
      shotLayer.width = 2400;
      shotLayer.height = 1200;
      const ctx = shotLayer.getContext('2d');
      ctx.scale(2, 2);
      for (const e of shots) {
        const [x, y] = project(e.xy, true),
          color = tone(e.k);
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, 53);
        gradient.addColorStop(0, color + '95');
        gradient.addColorStop(1, color + '00');
        ctx.fillStyle = gradient;
        ctx.fillRect(x - 54, y - 54, 108, 108);
        const a = e.shot;
        hits.unshift({
          event: e,
          x,
          y,
          r: 14,
          tip: [
            period(e.q),
            e.clock,
            g.people.get(e.actor)?.full_name,
            a.shot_type,
            a.shot_distance != null ? Math.round(a.shot_distance) + ' ft' : '',
            a.made ? 'Made' : 'Missed',
            e.assist && 'Assist · ' + e.assist.full_name,
          ]
            .filter(Boolean)
            .join(' · '),
        });
      }
      for (const { event: e, x, y } of hits.slice().reverse()) {
        if (e.shot.made) {
          dot(ctx, x, y, 8, '#0b0b17');
          dot(ctx, x, y, 6, tone(e.k));
        } else {
          text(ctx, '×', x, y, 34, '#111827');
          text(ctx, '×', x, y, 24, tone(e.k));
        }
      }
      const made = shots.filter((e) => e.shot.made).length;
      summary.textContent = shots.length
        ? made +
          ' / ' +
          shots.length +
          ' FG · ' +
          Math.round((made / shots.length) * 100) +
          '% mapped'
        : 'No mapped attempts yet';
    }
    c.drawImage(shotLayer, 0, 0, 1200, 600);
  }
  function draw(s) {
    last = s;
    const { e, time } = s,
      mode = ui.mode;
    c.setTransform(2, 0, 0, 2, 0, 0);
    const scene = (cache[mode] ??= floor(g.clubs[1], mode, logo, g.arena ? g.clubs : null));
    if (mode !== lastMode) {
      lastMode = mode;
      fx.mode(mode, !!canvas.closest('.immersive'));
      hovered = pointer = null;
      tooltip.hidden = true;
      canvas.title = '';
    }
    if (mode === 2) {
      c.drawImage(scene, 0, 0, 1200, 600);
      heat(s);
      return;
    }
    key = null;
    const { players, ball, handler, path, kind } = motion(s),
      focus = e.line.indexOf(ui.focus);
    const aim = ui.follow && focus >= 0 ? focus : handler;
    const camera =
      ui.follow && focus >= 0 ? players[focus][0] : players.reduce((sum, p) => sum + p[0], 0) / 10;
    const pan =
      mode || reduced.matches ? 0 : clamp((47 - camera) * 0.78 + (47 - ball[0]) * 0.12, -23, 23);
    const zoom = mode || reduced.matches ? 1 : 1.04;
    const offset = 600 * (1 - zoom) + pan;
    c.translate(offset, 300 * (1 - zoom));
    c.scale(zoom, zoom);
    c.drawImage(scene, 0, 0, 1200, 600);
    const pos = (p) => project(p, mode);
    function stroke(points, color, width = 3) {
      c.beginPath();
      for (const p of points) c.lineTo(...pos(p));
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    if (mode && ui.assign) {
      c.setLineDash([7, 6]);
      for (let i = 0; i < 5; i++) stroke([players[i], players[i + 5]], '#122942ad');
      c.setLineDash([]);
    }
    if (mode && ui.space) for (const p of players) dot(c, ...pos(p), 57, '#fcfff53d');
    if (path.length && kind === 'shot' && !mode && !reduced.matches) {
      const trail = path.slice(
        0,
        path.findIndex((p) => (p[0] - ball[0]) * (path.at(-1)[0] - path[0][0]) > 0)
      );
      if (trail.length) stroke([...trail.slice(-5), ball], '#ffdf9cbe', 3);
    }
    if (path.length && (mode || focus >= 0)) {
      c.setLineDash([9, 5]);
      stroke(path, '#fff');
      c.setLineDash([]);
    }
    if (pointer) hovered = hit(pointer)?.id;
    const points = players.map(pos);
    const labels = [],
      compact = canvas.clientWidth < 540,
      rad = compact ? 26 : 21;
    // Resolve crowding after perspective projection without changing the recorded locations.
    for (let pass = 0; pass < 3; pass++)
      points.forEach((p, i) => {
        for (let j = 0; j < i; j++) {
          const other = points[j],
            x = p[0] - other[0],
            y = p[1] - other[1],
            d = Math.hypot(x, y);
          if (!d || d >= 2.29 * rad) continue;
          const n = (2.29 * rad - d) / (2 * d);
          p[0] += x * n;
          p[1] += y * n;
          other[0] -= x * n;
          other[1] -= y * n;
        }
      });
    hits = [];
    const electric =
      ui.fx && e.assist && ui.effects.get(e.assist.id)?.a.ast >= 9 && time - e.t < 0.75
        ? e.line.indexOf(e.assist.id)
        : -1;
    const trails =
      (ui.trails && mode) || focus >= 0 || electric >= 0
        ? Array.from(
            { length: 5 },
            (_, j) => motion(g.at(Math.max(0, time - (5 - j) * 0.22))).players
          )
        : [];
    if (trails.length)
      players.forEach((p, i) => {
        if (i === electric) {
          const [x, y] = points[i];
          stroke([...trails.map((a) => a[i]), p], '#35ffe0', 8);
          c.beginPath();
          c.moveTo(x - 16, y);
          c.lineTo(x - 43, y - 8);
          c.lineTo(x - 37, y + 3);
          c.lineTo(x - 71, y - 5);
          c.strokeStyle = '#99ffe4';
          c.lineWidth = 4;
          c.stroke();
        } else if (i === focus || (mode && ui.trails))
          stroke([...trails.map((a) => a[i]), p], tone(i < 5 ? 0 : 1) + 'b0', 5);
      });
    const dt = time - e.t;
    if (!reduced.matches && dt < 0.65)
      for (const [old, id] of e.subs) {
        const i = e.line.indexOf(id);
        if (i < 0) continue;
        const [x, y] = pos(players[i]);
        c.globalAlpha = 1 - dt / 0.65;
        text(c, g.people.get(old).jersey_number || '–', x, y + dt * 105, 22, '#162034');
        c.globalAlpha = 1;
      }
    const order = players
      .map((_, i) => i)
      .sort((a, b) => (b === focus) - (a === focus) || (b === aim) - (a === aim));
    for (const i of order) {
      const id = e.line[i],
        p = g.people.get(id),
        [x, y] = points[i];
      const r =
        rad *
        (id === hovered ? 1.11 : 1) *
        (!reduced.matches && e.subs.some((pair) => pair[1] === id)
          ? 0.8 + 0.2 * clamp(dt / 0.5)
          : 1);
      c.globalAlpha = ui.focus && id !== ui.focus && id !== hovered ? 0.86 : 1;
      dot(c, x + 3, y + 8, r + 5, '#16122659', r * 0.86);
      if (mode === 0) dot(c, x, y + 24, r * 0.77, '#ffffff32', 7);
      const clear = !points.some(([px, py], j) => i !== j && Math.hypot(px - x, py - y) < r * 3.5);
      fx.draw(
        i,
        x * zoom + offset,
        y * zoom + 300 * (1 - zoom),
        r * zoom,
        id === hovered,
        i === handler,
        !!ui.focus && id !== ui.focus,
        clear
      );
      hits.push({
        id,
        x: x * zoom + offset,
        y: y * zoom + 300 * (1 - zoom),
        r: r + 8,
        tip: p.full_name,
      });
      const name =
        p.last_name ||
        p.full_name
          .replace(/ (Jr\.|Sr\.|II|III|IV)$/, '')
          .split(' ')
          .at(-1);
      const lit = ui.effects.get(id)?.active.length && ui.fx;
      const preferred = id === hovered || i === focus;
      if (
        preferred ||
        (ui.style !== 'Compact' && (!compact || ui.style === 'Name' || handler === i || clear))
      ) {
        const size = compact ? 25 : ui.style === 'Name' ? 21 : 17;
        c.font = '800 ' + size + 'px "Roboto Condensed",sans-serif';
        const w = c.measureText(name).width + 16,
          h = size + 7,
          lx = clamp(x, w / 2 + 28, 1172 - w / 2);
        const below = y + r + 18,
          above = y - r - (lit ? 54 : 19);
        for (const [tx, ly] of [
          [lx, below],
          [lx, above],
          [x + r + w / 2 + 6, y],
          [x - r - w / 2 - 6, y],
          [lx, below + h],
          [lx + w * 0.48, below],
          [lx - w * 0.48, below],
          [lx + w * 0.48, above],
          [lx - w * 0.48, above],
        ]) {
          if (ly < 48 || ly > 580 || tx < w / 2 + 25 || tx > 1175 - w / 2) continue;
          if (
            labels.some(
              (l) => Math.abs(l.x - tx) < (w + l.w) / 2 + 2 && Math.abs(l.y - ly) < h + 2
            ) ||
            players.some((v, j) => {
              const [px, py] = points[j];
              return (
                i !== j &&
                Math.abs(px - tx) < w / 2 + rad &&
                Math.abs(py - ly) <
                  rad +
                    h / 2 +
                    (py > ly && ui.fx && ui.effects.get(e.line[j])?.active.length ? 32 : 0)
              );
            })
          )
            continue;
          labels.push({ x: tx, y: ly, w });
          c.fillStyle = preferred ? '#faff96' : '#0a1228ea';
          c.beginPath();
          c.roundRect(tx - w / 2, ly - h / 2, w, h, 6);
          c.fill();
          text(c, name, tx, ly, size, preferred ? '#101a26' : 'white');
          break;
        }
      }
      c.globalAlpha = 1;
    }
    let [bx, by] = pos(ball);
    const [sx, sy] = pos(ball.slice(0, 2));
    if (e.shot?.made && dt < 0.48 && !mode) {
      const [x, y] = pos([e.right ? 88.75 : 5.25, 25, 10]);
      dot(c, x, y + 15, 8 + Math.sin(dt * 20) * 2, '#ffffffbb', 4);
    }
    if (handler >= 0) {
      const [x, y] = points[handler],
        dx = bx - x,
        dy = by - y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < rad + 10) {
        bx = x + (dx * (rad + 10)) / d;
        by = y + (dy * (rad + 10)) / d;
      }
    }
    dot(c, sx + 4, sy + 8, 12, '#090e2355', 5);
    fx.ball(bx * zoom + offset, by * zoom + 300 * (1 - zoom), time, zoom);
    showTip(s);
  }
  const resize = new ResizeObserver(() => {
    lastMode = undefined;
    if (last) draw(last);
  });
  resize.observe(canvas);
  return {
    draw,
    sync: fx.sync,
    update() {
      planMotion(g);
      key = null;
      hovered = pointer = null;
      tooltip.hidden = true;
    },
    destroy() {
      resize.disconnect();
      canvas.onpointerleave = null;
      logo.onload = null;
      canvas.onclick = canvas.onpointermove = null;
      cache.length = 0;
      last = null;
    },
  };
}
