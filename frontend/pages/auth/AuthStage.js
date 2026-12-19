import { routeStore } from '../../js/core/router.js';
import { createAuthVisual } from './AuthVisual.js';

// Both route sections stay mounted. Only the artwork and form transforms
// change during a switch, so the browser retains autofill and input state.
export function mountAuthStage() {
  const stage = document.createElement('main');
  stage.className = 'auth-stage';
  stage.hidden = true;
  const panels = ['login', 'signup'].map((id) => document.getElementById(id));
  const home = document.createElement('a');
  home.className = 'auth-home';
  home.href = '#dashboard';
  home.setAttribute('aria-label', 'Courtside IQ home');
  home.onclick = (event) => {
    event.preventDefault();
    window.navigate('dashboard');
  };
  stage.append(home, ...panels);
  document.body.append(stage);
  const visual = createAuthVisual(stage, home);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const viewport = window.visualViewport;
  let active = -1,
    frame = 0,
    moving = false,
    start = 0,
    portrait = false,
    width,
    height;
  let x = 0,
    y = 0,
    targetX = 0,
    targetY = 0;
  function resetPointer() {
    targetX = targetY = 0;
  }
  function updatePointer(event) {
    if (
      moving ||
      reduced.matches ||
      portrait ||
      event.pointerType !== 'mouse' ||
      stage.querySelector('input:focus,select:focus')
    )
      return;
    targetX = 8 * ((event.clientX / width) * 2 - 1);
    targetY = 6 * ((event.clientY / height) * 2 - 1);
    schedule();
  }
  function rest() {
    resetPointer();
    if (x || y) schedule();
  }
  function schedule() {
    if (!frame && active >= 0) frame = requestAnimationFrame(tick);
  }
  function settle(focus) {
    moving = false;
    stage.style.opacity = '';
    stage.removeAttribute('data-moving');
    home.inert = false;
    panels.forEach((panel, i) => {
      panel.inert = i !== active;
      panel.style.removeProperty('transform');
      panel.style.removeProperty('opacity');
    });
    if (active < 0) return;
    visual.draw(active);
    if (focus) panels[active].querySelector('h1')?.focus({ preventScroll: true });
  }
  function tick(now) {
    frame = 0;
    if (active < 0) return;
    if (!moving) {
      x += (targetX - x) * 0.17;
      y += (targetY - y) * 0.17;
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > 0.05) schedule();
      else {
        x = targetX;
        y = targetY;
      }
      visual.draw(active, x, y);
      return;
    }
    const progress = Math.max(0, (now - start) / (reduced.matches ? 180 : 1150));
    if (progress >= 1) {
      settle(true);
      return;
    }
    const t = active ? progress : 1 - progress;
    const { right, opacity, edge } = visual.draw(reduced.matches ? Math.round(t) : t);
    const fade = reduced.matches ? Math.abs(2 * t - 1) : opacity;
    stage.style.opacity = reduced.matches ? String(0.55 + 0.45 * fade) : '';
    panels.forEach((panel, i) => {
      panel.style.opacity = i === Number(right) ? fade : 0;
      const shift = portrait ? `0,${edge * 62}px` : `${(i ? -1 : 1) * edge * 26}%,0`;
      panel.style.transform = `translate(${shift}) scale(${1 - 0.08 * edge})`;
    });
    schedule();
  }
  function resize() {
    if (active < 0) return;
    width = stage.clientWidth;
    height = Math.min(window.innerHeight, Math.round(viewport?.height || window.innerHeight));
    if (!width || !height) return;
    stage.style.height = height + 'px';
    stage.style.top = (viewport?.offsetTop || 0) + 'px';
    portrait = width <= 740 || width < window.innerHeight * 0.96;
    stage.toggleAttribute('data-portrait', portrait);
    visual.resize(width, height, portrait);
    if (!moving) visual.draw(active);
    const field = stage.querySelector('input:focus,select:focus');
    if (field) field.scrollIntoView({ block: 'nearest' });
  }
  const themes = new MutationObserver(() => {
    if (active >= 0) visual.theme();
  });
  function sync() {
    const next = panels.findIndex((panel) => panel.id === routeStore.get());
    if (next === active) return;
    const previous = active;
    active = next;
    cancelAnimationFrame(frame);
    frame = 0;
    x = y = 0;
    resetPointer();
    stage.style.opacity = '';
    stage.hidden = active < 0;
    if (active < 0) {
      themes.disconnect();
      window.removeEventListener('resize', resize);
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      settle(false);
      return;
    }
    if (previous < 0) {
      visual.theme();
      themes.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'data-club'],
      });
      window.addEventListener('resize', resize);
      viewport?.addEventListener('resize', resize);
      viewport?.addEventListener('scroll', resize);
      resize();
      settle(true);
      return;
    }
    if (moving) {
      settle(true);
      return;
    }
    moving = true;
    stage.setAttribute('data-moving', '');
    home.inert = true;
    panels.forEach((panel, i) => {
      panel.inert = true;
      panel.style.opacity = i === previous ? 1 : 0;
    });
    panels[active].scrollTop = 0;
    start = performance.now();
    schedule();
  }
  stage.addEventListener('pointermove', updatePointer);
  stage.addEventListener('pointerleave', rest);
  stage.addEventListener('focusin', rest);
  routeStore.subscribe(sync);
  sync();
}
