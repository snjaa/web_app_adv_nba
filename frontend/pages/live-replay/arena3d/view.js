import { button, icon } from '../broadcast.js';
import { court } from '../court.js';
import { clamp, sin, cos, X, Z } from './math.js';
import { rig } from './camera.js';
import { overlay } from './overlay.js';
import { renderer } from './renderer.js';
import { athlete } from './athlete.js';
import { reconstruction } from './motion.js';
import { uniforms, homeFloor, venue, numbers } from './venue.js';
import { radius } from './physics.js';
const presets = ['Low', 'Medium', 'High', 'Ultra'];
const key = 'courtside.studio.3d.v1';
const flags = {
  shadows: 'Shadows',
  reflections: 'Floor reflections',
  names: 'Player names',
  fx: 'Player effects',
  shots: 'Shot trails',
};
export function preferences() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(key)) || {
      fx: localStorage.getItem('courtside.live.fx') !== 'off',
    };
  } catch {}
  const settings = {
    quality: 'Auto',
    names: true,
    fx: true,
    shadows: true,
    reflections: true,
    shots: true,
    crowd: 'Auto',
    sensitivity: 100,
    resolution: 100,
    camera: 0,
  };
  for (const k in settings) if (typeof stored[k] === typeof settings[k]) settings[k] = stored[k];
  settings.resolution = clamp(settings.resolution, 50, 125);
  settings.sensitivity = clamp(settings.sensitivity, 50, 180);
  settings.camera = clamp(Math.round(settings.camera), 0, 3);
  return settings;
}
function save(ui) {
  const values = {};
  for (const k of [
    ...Object.keys(flags),
    'quality',
    'crowd',
    'resolution',
    'sensitivity',
    'camera',
  ])
    values[k] = ui[k];
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {}
}
export function controls() {
  return (
    '<div class="rs-cameras">' +
    ['Broadcast', 'Baseline', 'Overhead', 'Follow']
      .map(
        (v, i) =>
          '<button data-camera="' +
          i +
          '" title="' +
          v +
          '" aria-label="' +
          v +
          '">' +
          icon(['camera', 'baseline', 'tactics', 'follow'][i]) +
          '<span>' +
          v +
          '</span></button>'
      )
      .join('') +
    '</div><div class="av-tools">' +
    button('map', 'Shot map') +
    button('minus', 'Zoom out') +
    button('plus', 'Zoom in') +
    button('restartView', 'Reset camera', icon('restart')) +
    button('names', 'Player names', 'Aa') +
    button('graphics', 'Graphics settings', icon('settings')) +
    '</div>'
  );
}
export function graphics() {
  const menu = (id, label, items) =>
    '<label>' +
    label +
    '<select data-graphics="' +
    id +
    '">' +
    items.map((v) => '<option>' + v + '</option>').join('') +
    '</select></label>';
  return (
    '<fieldset class="av-graphics"><legend>Graphics</legend>' +
    menu('quality', 'Quality', ['Auto', ...presets]) +
    menu('crowd', 'Audience', ['Auto', 'Off', 'Low', 'Full']) +
    Object.entries(flags)
      .map(
        ([key, label]) =>
          '<label>' + label + '<input type="checkbox" data-graphics="' + key + '"></label>'
      )
      .join('') +
    ['sensitivity', 'resolution']
      .map(
        (id, i) =>
          '<label>' +
          (i ? 'Render resolution' : 'Camera sensitivity') +
          ' <output></output><input data-graphics="' +
          id +
          '" type="range" min="50" max="' +
          (i ? 125 : 180) +
          '" step="5"></label>'
      )
      .join('') +
    '</fieldset>'
  );
}
export function arena(root, g, ui, select, replay, invalidate, signal) {
  const q = (s) => root.querySelector(s),
    act = (id) => q('[data-act="' + id + '"]');
  const stage = q('.rs-stage'),
    base = q('canvas'),
    cv = document.createElement('canvas'),
    hud = document.createElement('canvas');
  cv.className = 'av-world';
  hud.className = 'av-overlay';
  cv.setAttribute(
    'aria-label',
    'Reconstructed 3D court. Drag to orbit, pinch or scroll to zoom. Select a player for stats.'
  );
  hud.setAttribute('aria-hidden', 'true');
  base.after(cv, hud);
  const camera = rig(),
    labels = overlay(hud, g, ui),
    logo = new Image(),
    kits = uniforms(g.clubs),
    matchup = g.arena ? g.clubs : null;
  let lastEffects,
    gl,
    draw,
    baskets,
    scene,
    hover,
    fallback,
    atlas,
    mode,
    prev,
    level,
    renderScale = 1,
    frames = 0,
    elapsed = 0,
    dead = false;
  const input = (node, name, fn) => node.addEventListener(name, fn, { signal, passive: false });
  function disable() {
    draw?.dispose();
    draw = null;
    mode = undefined;
    stage.classList.add('av-flat');
    for (const b of stage.querySelectorAll('[data-camera]')) b.hidden = +b.dataset.camera === 1;
    q('.av-graphics').hidden = true;
  }
  function init() {
    if (dead || !gl || gl.isContextLost()) return;
    draw?.dispose();
    draw = null;
    atlas = mode = undefined;
    try {
      const auto =
        navigator.hardwareConcurrency <= 4 || matchMedia('(max-width:650px)').matches ? 1 : 2;
      level = presets.includes(ui.quality) ? presets.indexOf(ui.quality) : auto;
      draw = renderer(gl, level);
      homeFloor(draw, g.clubs[1], logo, matchup);
      baskets = venue(draw, g.clubs[1], ui, matchup);
      scene ??= reconstruction(g);
      stage.classList.remove('av-flat');
      q('[data-camera="1"]').hidden = false;
      q('.av-graphics').hidden = false;
      renderScale = 1;
    } catch (err) {
      console.warn('Using 2D basketball court', err);
      disable();
    }
  }
  try {
    gl = cv.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {}
  if (gl) init();
  else disable();
  input(cv, 'webglcontextlost', (e) => {
    e.preventDefault();
    disable();
    invalidate();
  });
  input(cv, 'webglcontextrestored', () => {
    init();
    invalidate();
  });
  logo.crossOrigin = 'anonymous';
  logo.onload = () => {
    if (draw) {
      homeFloor(draw, g.clubs[1], logo, matchup);
      invalidate();
    }
  };
  if (gl && !matchup && g.clubs[1].logo) logo.src = g.clubs[1].logo;
  const resize = new ResizeObserver(invalidate);
  resize.observe(stage);
  function syncSettings() {
    for (const n of root.querySelectorAll('[data-graphics]')) {
      const v = ui[n.dataset.graphics];
      if (n.type === 'checkbox') n.checked = v;
      else n.value = v;
      if (n.type === 'range') n.previousElementSibling.textContent = v + '%';
    }
    act('names').setAttribute('aria-pressed', ui.names);
  }
  for (const n of root.querySelectorAll('[data-graphics]'))
    n.oninput = () => {
      const id = n.dataset.graphics;
      if (id === 'fx') {
        if (ui.fx !== n.checked) q('.pf-toggle').click();
        return;
      }
      ui[id] = n.type === 'checkbox' ? n.checked : n.type === 'range' ? +n.value : n.value;
      save(ui);
      syncSettings();
      if (id === 'quality' || id === 'crowd') init();
      invalidate();
    };
  input(q('.pf-toggle'), 'click', () => {
    syncSettings();
    save(ui);
  });
  act('names').onclick = () => {
    ui.names = !ui.names;
    save(ui);
    syncSettings();
    invalidate();
  };
  act('restartView').onclick = () => {
    camera.reset();
    invalidate();
  };
  function zoom(f) {
    camera.scale(f);
    invalidate();
  }
  act('plus').onclick = () => zoom(0.83);
  act('minus').onclick = () => zoom(1.2);
  syncSettings();
  let accent;
  function theme() {
    const css = getComputedStyle(root);
    const raw =
      css.getPropertyValue('--team-highlight').trim() || css.getPropertyValue('--violet').trim();
    accent = /^#[0-9a-f]{6}$/i.test(raw) ? raw : '#ffffff';
    invalidate();
  }
  const appearance = new MutationObserver(theme);
  appearance.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-club', 'data-theme', 'style'],
  });
  const points = new Map();
  let moved = false;
  const pixel = (e) => {
    const r = cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const distance = () => {
    const [a, b] = [...points.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  input(cv, 'wheel', (e) => {
    e.preventDefault();
    zoom(Math.exp(clamp(e.deltaY, -200, 200) * 0.00135));
  });
  input(cv, 'pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    points.set(e.pointerId, pixel(e));
    moved = points.size > 1;
  });
  input(cv, 'pointermove', (e) => {
    const p = pixel(e),
      old = points.get(e.pointerId);
    if (!old) {
      const id = labels.hit(...p);
      if (hover !== id) {
        hover = id;
        cv.style.cursor = hover ? 'pointer' : 'grab';
        invalidate();
      }
      return;
    }
    const dx = p[0] - old[0],
      dy = p[1] - old[1];
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    hover = null;
    const before = points.size === 2 ? distance() : 0;
    points.set(e.pointerId, p);
    if (before) zoom(before / Math.max(1, distance()));
    else camera.orbit(dx * ui.sensitivity * 0.000073, dy * ui.sensitivity * 0.000055);
    invalidate();
  });
  input(cv, 'pointerup', (e) => {
    if (points.delete(e.pointerId) && !moved) {
      const id = labels.hit(...pixel(e));
      if (id) select(id);
    }
  });
  input(cv, 'lostpointercapture', (e) => points.delete(e.pointerId));
  input(cv, 'pointerleave', () => {
    if (hover) {
      hover = null;
      invalidate();
    }
  });
  function adapt(now, W) {
    const delta = now - prev;
    prev = now;
    if (delta < 100 && delta > 3) {
      frames++;
      elapsed += delta;
    }
    if (frames === 36) {
      renderScale = clamp(
        renderScale + (elapsed > 1200 ? -0.12 : elapsed < 745 ? 0.065 : 0),
        0.64,
        1
      );
      elapsed = frames = 0;
    }
    return clamp(
      ((Math.min(
        Math.max(devicePixelRatio, level >= 2 ? 1.28 : 1),
        [1, 1.35, 1.75, 2][level],
        [1120, 1520, 2048, 2880][level] / W
      ) *
        ui.resolution) /
        100) *
        renderScale,
      0.41,
      2.5
    );
  }
  function render(s) {
    if (dead || document.hidden) return;
    const flat = !draw || ui.mode === 2;
    if (mode !== ui.mode) {
      mode = ui.mode;
      hover = null;
      if (!accent) theme();
      base.hidden = !flat;
      cv.hidden = hud.hidden = flat;
      stage.classList.toggle('av-enabled', !flat);
      act('map').setAttribute('aria-pressed', mode === 2);
      if (!flat && fallback) {
        fallback.destroy();
        fallback = null;
        lastEffects = null;
        stage.querySelector('.pf-layer')?.remove();
        stage.querySelector('.pf-tooltip')?.remove();
      }
    }
    if (flat) {
      fallback ??= court(base, g, ui, select, replay, q('.rs-map span'));
      if (lastEffects !== ui.effects) {
        fallback.sync(s);
        lastEffects = ui.effects;
      }
      fallback.draw(s);
      return;
    }
    const W = cv.clientWidth,
      H = cv.clientHeight;
    if (!W || !H) return;
    const now = performance.now(),
      scale = adapt(now, W),
      w = Math.round(W * scale),
      h = Math.round(H * scale);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const sc = scene(s),
      focus = s.e.line.indexOf(ui.focus),
      cam = camera.update(sc, W, H, ui.camera, focus, now);
    if (!atlas || s.e.line.some((id, i) => atlas[i] !== id)) {
      numbers(draw, s.e.line, g.people, kits);
      atlas = s.e.line;
    }
    draw.begin();
    baskets(sc, cam.eye, ui.shotClock);
    const heads = sc.players.map((p, i) => {
      const side = +(i >= 5),
        id = s.e.line[i];
      const [x, y, z, size] = cam.screen(p.p);
      draw.shadows.set([p.p[0], p.air, p.p[2]], i * 3);
      if (z < 0.2 || x < -3 * size || x > W + 3 * size || y < -4 * size || y > H + 13 * size)
        return null;
      const head = athlete(draw, sc, i, kits[side], level > 0 && size > 7);
      if (id === ui.focus || id === hover || sc.held === i) {
        draw.ring(
          [p.p[0], 0.05, p.p[2]],
          1.38,
          0.095,
          matchup && id !== hover
            ? g.clubs[side].tone
            : id === ui.focus
              ? accent
              : id === hover
                ? 'ffffff'
                : g.clubs[side].primary,
          X,
          Z,
          5
        );
      }
      return head;
    });
    const t = s.time * 10,
      x = cos(t) * radius,
      y = sin(t) * radius;
    draw.put(draw.orb, sc.ball, [x, y, 0], [-y, x, 0], [0, 0, radius], 'ff650e', 6);
    draw.shadows.set(sc.ball, 30);
    draw.paintFrame(cam, ui, sc.good && sc.impact >= 0 ? Math.max(0, 1 - sc.impact) : 0);
    labels.draw(cam, sc, s, heads, hover, W, H, ui, level, sc.sample);
    if (cam.moving) invalidate();
  }
  return {
    save: () => save(ui),
    draw(s) {
      try {
        render(s);
      } catch (err) {
        if (!draw || ui.mode === 2) throw err;
        console.warn('Falling back to 2D court', err);
        disable();
        render(s);
      }
    },
    update() {
      scene = draw ? reconstruction(g) : null;
      fallback?.update();
      // Arena seats have fixed jerseys. The line comparison in render detects substitutions.
      if (!g.arena) atlas = null;
    },
    destroy() {
      dead = true;
      resize.disconnect();
      appearance.disconnect();
      fallback?.destroy();
      logo.onload = null;
      draw?.dispose();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      points.clear();
    },
  };
}
