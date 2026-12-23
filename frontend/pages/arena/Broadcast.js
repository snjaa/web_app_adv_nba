import { h, div, btn, rivals, clock, tag } from './ui.js';
import { useRef, useEffect, useState } from '../../js/core/runtime.js';
import { camera, renderer, screen } from './renderer.js';
import { hardwood, overhead } from './court.js';
import { scene, timeline } from './motion.js';
export const period = (q) => (q < 5 ? 'Q' + q : 'OT' + (q - 4));
const luma = (c) =>
  parseInt(c.slice(1, 3), 16) * 0.3 +
  parseInt(c.slice(3, 5), 16) * 0.59 +
  parseInt(c.slice(5, 7), 16) * 0.11;
export function Broadcast({ view, track, mode }) {
  const base = useRef(),
    overlay = useRef(),
    hits = useRef([]),
    current = useRef();
  current.current = view;
  const [gpu, set] = useState(true);
  useEffect(() => {
    const bg = base.current,
      ui = overlay.current,
      g = ui.getContext('2d');
    const { r } = current.current,
      colors = rivals(...r.teams.map((t) => t.kit)),
      texture = hardwood(r.teams, colors);
    let gl;
    try {
      gl = renderer(bg, texture, colors);
    } catch {
      gl = null;
    }
    if (!gl) set(false);
    const fallback = () => {
      gl?.dispose();
      gl = null;
      set(false);
    };
    bg.addEventListener('webglcontextlost', fallback);
    let raf,
      pan = 47,
      prev = 0,
      lens,
      cache,
      frames = 0,
      total = 0;
    function loop(ts) {
      raf = requestAnimationFrame(loop);
      const v = current.current,
        { r, f, selected, follow, paths } = v;
      if (document.hidden || document.body.dataset.page !== 'arena' || !f) return;
      const ms = v.ms(),
        dt = Math.min(100, ts - prev);
      const key = [
        f.seq,
        ms,
        v.mode,
        selected,
        follow,
        paths,
        v.overlay,
        v.quality,
        v.shadows,
        ui.clientWidth,
      ].join(':');
      if (cache === key) return;
      cache = key;
      prev = ts;
      const cap = { Low: 880, Medium: 1280, High: 2160, Automatic: v.limit.current }[v.quality];
      const w = Math.min(cap, Math.round(ui.clientWidth * Math.min(2, devicePixelRatio))),
        height = Math.round(w / 1.88);
      if (!w) return;
      if (w !== ui.width || height !== ui.height)
        for (const el of [bg, ui]) {
          el.width = w;
          el.height = height;
        }
      const { figures, ball, owner, shooter, marker, net } = scene(f, r.frames[v.index - 1], ms);
      const target = figures.find((a) => selected === a.team * 10 + a.id);
      pan += ((follow && target ? target.x : ball[0]) - pan) * (1 - Math.exp(-dt / 290));
      const tactical = !gl || v.mode === 'Tactical' || v.quality === 'Low';
      const next = camera(tactical ? 'Tactical' : v.mode, pan);
      lens =
        !lens || tactical
          ? next
          : next.map((value, i) => lens[i] + (value - lens[i]) * (1 - Math.exp(-dt / 170)));
      const play = timeline(f, ms);
      if (!tactical && f.moment && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const zoom = 1 + 0.036 * Math.sin(Math.PI * Math.max(0, (play.u - 0.55) / 0.45));
        lens[1] = next[1] * zoom;
      }
      const project = screen(lens, w, height);
      g.clearRect(0, 0, w, height);
      if (tactical) overhead(g, texture, colors, figures, ball, project);
      else gl.draw(lens, figures, ball, v.shadows, net);
      if (!tactical) {
        for (let k = 0; k < 52; k++) {
          const x = 47 + 54 * Math.sin(k * 7.313),
            z = 1 + (k % 7);
          const [cx, cy] = project(x, -5, z);
          g.globalAlpha = 0.16 + 0.14 * Math.sin(k + ms * 0.003);
          g.fillStyle = k % 2 ? '#ffffff' : colors[k % 2];
          g.fillRect(cx, cy, 2 + w * 0.001, 2 + w * 0.001);
        }
        g.globalAlpha = 1;
      }
      const size = Math.max(w * 0.012, Math.min(w * 0.024, (11 * w) / ui.clientWidth));
      function lane(a, b, color) {
        g.beginPath();
        g.setLineDash([size * 0.4, size * 0.45]);
        g.moveTo(...project(...a));
        g.lineTo(...project(...b));
        g.strokeStyle = color;
        g.lineWidth = size * 0.16;
        g.stroke();
        g.setLineDash([]);
      }
      if (tactical && paths) {
        lane(
          [figures[shooter].x, figures[shooter].y],
          [figures[marker].x, figures[marker].y],
          '#ff632d'
        );
        if (owner >= 0)
          for (const a of figures)
            if (a.team === f.a) lane([figures[owner].x, figures[owner].y], [a.x, a.y], '#ffffffa6');
      }
      if (tactical && v.overlay === 'Spacing') {
        g.lineWidth = 1.5;
        for (const a of figures.filter((p) => p.team === f.a)) {
          g.beginPath();
          g.arc(...project(a.x, a.y), w * 0.045, 0, Math.PI * 2);
          g.fillStyle = '#dafa6620';
          g.fill();
          g.strokeStyle = '#efff96';
          g.stroke();
        }
      }
      if (tactical && v.overlay === 'Shots') {
        for (let j = 0; j < v.index; j++) {
          const shot = r.frames[j];
          if (!shot.events.some((e) => e[2] === 'fga')) continue;
          const [x, y] = project(...shot.spot);
          g.beginPath();
          g.arc(x, y, Math.max(2.5, w * 0.004), 0, Math.PI * 2);
          g.fillStyle = shot.make ? '#04a969' : '#d82c3c';
          g.fill();
          g.strokeStyle = '#ffffffb0';
          g.lineWidth = 1;
          g.stroke();
        }
      }
      if (target) lane(...target.path, '#0afaff');
      if (target && v.readout.current)
        v.readout.current.textContent =
          target.action +
          (target.hasBall ? ' · Ball handler' : ' · Off ball') +
          ' · ' +
          Math.round(Math.hypot(target.vx, target.vy)) +
          ' ft/s';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      hits.current = [];
      const boxes = [];
      for (const [i, a] of figures.entries()) {
        const p = r.teams[a.team].roster[a.id],
          active = target === a;
        const [x, y] = project(a.x, a.y, tactical ? 0 : 3 + a.z);
        hits.current.push({ x, y, key: a.team * 10 + a.id });
        if (active || owner === i) {
          const [cx, cy] = project(a.x, a.y);
          g.beginPath();
          g.ellipse(cx, cy, w * 0.021, w * (tactical ? 0.021 : 0.009), 0, 0, Math.PI * 2);
          g.strokeStyle = active ? '#00f9ff' : '#f7ff64';
          g.lineWidth = 3;
          g.stroke();
        }
        const name =
          active ||
          (tactical && ui.clientWidth >= 740) ||
          (!tactical && owner === i && ui.clientWidth > 540);
        if (name) {
          let [, yy] = project(a.x, a.y, a.z + 7);
          if (tactical) yy -= w * 0.015;
          const text = p.name
            .replace(/ (Jr\.|III|II|IV)$/, '')
            .split(' ')
            .at(-1);
          g.font = 'bold ' + size + 'px system-ui';
          const width = g.measureText(text).width + size;
          for (let k = 0; k < 4; k++) {
            if (
              boxes.some(
                (b) =>
                  Math.abs(b.x - x) < (width + b.width) * 0.5 && Math.abs(b.yy - yy) < size * 1.6
              )
            )
              yy -= size * 1.65;
            else break;
          }
          boxes.push({ x, yy, width });
          g.fillStyle = '#0a1228ed';
          g.fillRect(x - width / 2, yy - size * 1.9, width, size * 1.5);
          g.fillStyle = 'white';
          g.fillText(text, x, yy - size * 1.15);
        }
        if (tactical || ui.clientWidth > 570) {
          g.font = '900 ' + size + 'px system-ui';
          g.fillStyle = luma(colors[a.team]) > 149 ? '#091426' : '#fff';
          g.strokeStyle = g.fillStyle === '#fff' ? '#101326' : 'white';
          g.lineWidth = 2;
          g.strokeText(p.number, x, y);
          g.fillText(p.number, x, y);
        }
      }
      const [bx, by] = project(...ball);
      g.fillStyle = '#ff782c';
      g.strokeStyle = '#5c230a';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(bx, by, Math.max(3, w * 0.005), 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.ellipse(bx, by, Math.max(1, w * 0.002), Math.max(3, w * 0.005), ms * 0.006, 0, Math.PI * 2);
      g.stroke();
      if (gl && !tactical && ms < f.duration) {
        total += dt;
        if (++frames === 120) {
          if (v.quality === 'Automatic' && total > 4100) {
            if (v.limit.current > 1000) v.limit.current = Math.round(v.limit.current * 0.72);
            else fallback();
          }
          total = frames = 0;
        }
      }
    }
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      bg.removeEventListener('webglcontextlost', fallback);
      gl?.dispose();
    };
  }, []);
  function select(e) {
    const el = overlay.current,
      b = el.getBoundingClientRect();
    const near = hits.current
      .map((p) => [
        Math.hypot(
          e.clientX - b.left - (p.x * b.width) / el.width,
          e.clientY - b.top - (p.y * b.height) / el.height
        ),
        p.key,
      ])
      .sort((a, b) => a[0] - b[0])[0];
    track(near?.[0] < Math.max(20, b.width * 0.033) && near[1] !== view.selected ? near[1] : -1);
  }
  return div(
    'a-court',
    h('canvas', { ref: base, 'aria-hidden': true }),
    h('canvas', {
      ref: overlay,
      onClick: view.review ? undefined : select,
      'aria-label': 'Game court. Select a player here or in Tracking.',
    }),
    div('a-bug', gpu && view.quality !== 'Low' ? mode : 'Tactical · 2D'),
    view.review &&
      div('a-review', 'Instant replay · ' + period(view.f.q) + ' · ' + clock(view.f.start)),
    view.flash &&
      !view.r.break &&
      h(
        'div',
        { key: view.flash.seq, className: 'a-flash' },
        tag(view.flash.heading),
        h('strong', null, view.flash.name),
        h('span', null, view.flash.line)
      ),
    view.r.break && !view.c.replaying && !view.review && div('a-break', view.r.break)
  );
}
export function Score({ v, t }) {
  const { r, c, f } = v,
    colors = rivals(...r.teams.map((t) => t.kit));
  const fouls = t.u < 0.87 ? (f.startFouls ?? f.fouls) : f.fouls;
  const team = (i) => {
    const k = r.teams[i].kit;
    return h(
      'div',
      { className: 'a-scoreteam', style: { '--kit': colors[i] } },
      div(
        '',
        h('b', null, (f.a === i ? '● ' : '') + k.abbr),
        h('span', null, ' ' + k.name),
        h(
          'small',
          null,
          f.timeouts[i] +
            ' TO · ' +
            fouls[i] +
            ' PF' +
            (fouls[1 - i] >= (f.q > 4 ? 4 : 5) ? ' · BONUS' : '')
        )
      ),
      h('strong', { key: t.score[i] }, t.score[i])
    );
  };
  const final = r.phase === 'finished' && !c.replaying;
  return div(
    'a-score',
    team(0),
    div(
      'a-clock',
      tag(
        final
          ? 'Final'
          : (c.replaying ? 'Replay' : c.side < 0 ? 'Watch' : 'Live') + ' • ' + period(f.q)
      ),
      h('strong', null, clock(t.clock)),
      h('b', null, final ? 'FT' : t.shot)
    ),
    team(1)
  );
}
