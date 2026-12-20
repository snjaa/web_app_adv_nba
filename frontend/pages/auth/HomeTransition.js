import { mix } from '../../js/core/theme.js';

const lerp = (a, b, t) => a + (b - a) * t;
function segment(t, a, b) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

// Both endpoints are in viewport pixels. The auth SVG has a 1:1 viewBox,
// so only the visual viewport offset needs to be removed.
function measure(stage, art, hero, logo) {
  const origin = stage.getBoundingClientRect();
  const box = (node) => {
    const { left, top, width, height } = node.getBoundingClientRect();
    if (!width || !height) throw Error('Transition endpoint is hidden');
    return { x: left - origin.left, y: top - origin.top, width, height };
  };
  const circle = (node) => {
    const { x, y, width, height } = box(node);
    return { x: x + width / 2, y: y + height / 2, r: width / 2 };
  };
  const end = circle(logo);
  // The brand is rotated. Its bounding square is wider than its visible disk.
  end.r = Math.min(logo.offsetWidth, logo.offsetHeight) / 2;
  return {
    start: circle(art.basketball.firstElementChild),
    end,
    panel: box(art.trail),
    banner: box(hero),
    width: origin.width,
  };
}

// Reuse the mounted SVG as the temporary foreground. The one ball, its
// leather pattern and its seams stay attached for the entire journey.
export function homeTransition({ stage, visual, panel, offset, toHome, resize, done }) {
  const app = document.querySelector('.app');
  const logo = app.querySelector('.brand-symbol');
  const { art } = visual;
  const from = visual.palette;
  const side = Number(panel.id === 'signup');
  let frame,
    observer,
    geometry,
    started,
    finished = false,
    dirty = true;
  let colors = [],
    resolve,
    shadow,
    hero;
  const settled = new Promise((r) => {
    resolve = r;
  });
  const layer = art.wave.ownerSVGElement;
  const background = art.court.parentNode;
  const ripple = document.createElementNS(layer.namespaceURI, 'circle');
  ripple.setAttribute('class', 'auth-landing');
  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    window.removeEventListener('pagehide', finish);
    ripple.remove();
    delete document.body.dataset.homeFlight;
    delete panel.dataset.flightPanel;
    app.inert = stage.inert = false;
    for (const key of ['nav', 'word', 'tools', 'hero', 'favorites', 'cards', 'mark'])
      app.style.removeProperty('--enter-' + key);
    stage.style.removeProperty('--flight-veil');
    if (toHome && from) for (const [key] of from.form) stage.style.removeProperty(key);
    for (const node of [background, art.basketball, art.shadow, art.court, panel])
      node.style.opacity = '';
    panel.style.transform = '';
    try {
      done();
    } finally {
      resolve();
    }
  }
  function invalidate() {
    dirty = true;
  }
  function draw(t) {
    const { start, end, panel: bounds, banner, width } = geometry;
    const portrait = stage.hasAttribute('data-portrait');
    const exit = segment(t, 0, 0.29),
      spread = segment(t, 0.045, 0.66);
    const fly = segment(t, 0.025, 0.85),
      settle = segment(t, 0.81, 1);
    const arc = 4 * fly * (1 - fly);
    const x = lerp(start.x, end.x, fly) + arc * width * (portrait ? 0.04 : side ? 0.028 : 0.12);
    const y = lerp(start.y, end.y, fly) - arc * (start.y - end.y) * (portrait ? 0.19 : 0.234);
    const radius =
      lerp(end.r, start.r, (1 - fly) ** 1.28) * (1 + 0.055 * Math.sin(settle * Math.PI));
    art.basketball.setAttribute('transform', `translate(${x} ${y}) scale(${radius / 121})`);
    art.spin.setAttribute(
      'transform',
      `rotate(${(side ? 340 : -28) + offset[0] * 0.64 - (side ? 278 : 270) * segment(t, 0, 0.89)})`
    );
    const land = segment(t, 0.85, 0.98);
    art.basketball.style.opacity = 1 - land;
    ripple.setAttribute('r', end.r * (1 + settle * 0.65));
    ripple.style.opacity = 0.5 * Math.sin(settle * Math.PI);

    const left = lerp(bounds.x, banner.x, spread),
      top = lerp(bounds.y, banner.y, spread);
    const w = lerp(bounds.width, banner.width, spread),
      h = lerp(bounds.height, banner.height, spread);
    const r = 14 * 4 * spread * (1 - spread);
    art.wave.setAttribute(
      'd',
      `M${left + r} ${top}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}Z`
    );
    background.style.opacity = 1 - segment(t, 0.61, 0.84);
    art.hero.setAttribute('opacity', 1 - exit);
    art.shadow.style.opacity = shadow * (1 - segment(t, 0, 0.36));
    art.court.style.opacity = 0.168 * (1 - segment(t, 0.28, 0.75));
    panel.style.opacity = 1 - exit;
    panel.style.transform = portrait
      ? `translateY(${exit * 42}px)`
      : `translateX(${(side ? -1 : 1) * exit * 14}%)`;
    stage.style.setProperty('--flight-veil', 1 - segment(t, 0.22, 0.65));
    for (const [key, a, b] of colors)
      stage.style.setProperty(key, mix(a, b, segment(t, 0.09, 0.68)));
    const enter = (key, value) => app.style.setProperty('--enter-' + key, value);
    enter('nav', segment(t, 0.37, 0.75));
    enter('word', segment(t, 0.71, 0.89));
    enter('tools', segment(t, 0.49, 0.83));
    enter('hero', segment(t, 0.61, 0.73));
    enter('favorites', segment(t, 0.61, 0.9));
    enter('cards', segment(t, 0.67, 0.97));
    enter('mark', land);
  }
  function tick(now) {
    if (finished) return;
    try {
      if (dirty) {
        dirty = false;
        hero = app.querySelector('#dashboard .editorial-hero');
        if (!hero || !logo) return fallback();
        // Discard only the outer route's default 8px slide before measuring.
        for (const animation of hero.parentNode.getAnimations())
          if (animation.animationName === 'page-in') animation.finish();
        resize();
        visual.draw(side, ...offset);
        shadow = Number(art.shadow.getAttribute('opacity'));
        geometry = measure(stage, art, hero, logo);
        art.wave.removeAttribute('transform');
        ripple.setAttribute('cx', geometry.end.x);
        ripple.setAttribute('cy', geometry.end.y);
        if (!observer && window.ResizeObserver) {
          observer = new ResizeObserver(invalidate);
          for (const node of [
            hero,
            logo,
            app.querySelector('.masthead'),
            app.querySelector('.api-seasonbar'),
          ])
            if (node) observer.observe(node);
        }
      }
      started ??= now;
      const t = Math.min(1, (now - started) / 900);
      draw(toHome ? t : 1 - t);
      if (t === 1) finish();
      else frame = requestAnimationFrame(tick);
    } catch {
      fallback();
    }
  }
  function fallback() {
    finish();
    (toHome ? app : stage).animate?.([{ opacity: 0.55 }, { opacity: 1 }], { duration: 150 });
  }
  try {
    document.body.dataset.homeFlight = toHome ? 'out' : 'in';
    panel.dataset.flightPanel = '';
    stage.inert = app.inert = true;
    stage.hidden = false;
    window.scrollTo({ top: 0, behavior: 'instant' });
    window.addEventListener('pagehide', finish);
    layer.append(ripple);
    const target = visual.theme();
    if (toHome && from) {
      for (const [key, value] of from.form) stage.style.setProperty(key, value);
      colors = Object.entries(target.paint)
        .filter(([k, b]) => from.paint[k] !== b)
        .map(([k, b]) => ['--' + k, from.paint[k], b]);
    }
    // Let the dashboard's route observer mount the actual hero first.
    frame = requestAnimationFrame(tick);
  } catch {
    queueMicrotask(fallback);
  }
  return { finish, invalidate, settled };
}
