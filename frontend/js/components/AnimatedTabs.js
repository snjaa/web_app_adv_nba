import { reduced } from '../core/transition-manager.js';
import { icon } from './NavigationIcon.js';
import { slideMarker, ease } from './indicator.js';
import { panelMotion } from './panel-motion.js';

// Explicit opt-in: menus, editable fields and adjacent action buttons stay native.
// Panel selectors are scoped to the closest owner, never to the entire page.
const groups = [
  ['.fy-tabs', 'Following'],
  ['.dv-tabs', 'Profile options', null, null, null],
  ['.hc-tabs', 'Statistic categories', '.hc-body', '[role=tabpanel]'],
  ['.lc-comparison header [role=group]', 'Lineup statistics', '.lc-comparison', '.lc-rows'],
  ['#predict .tabs', 'Projection statistics', 'article', 'table'],
  ['.rs-datelist', 'Game day', '.rs-results', '.rs-games'],
  ['.lg-strip', 'Matchups', '#live', '.rs-studio'],
  ['.rs-cameras', 'Camera'],
  ['.rs-tabs', 'Game analysis', '.rs-analysis', '.rs-feed:not([hidden]), .pf-player:not([hidden])'],
  ['.pf-teams', 'Team analysis', '.rs-analysis', '.rs-feed'],
  ['.rs-periods', 'Quarter'],
  ['.follow-tabs', 'Following', '.personal-dialog', '.follow-options'],
  ['.theme-options, .iq-modes', 'Appearance'],
  ['.ui-tabs', 'Options'],
  ['.a-sections', 'Arena navigation', '.a-wrap', '.a-page'],
  ['.mh-tabs', 'Match results'],
  ['.a-presets', 'Lineup preset', '.a-stack', '.a-half'],
  ['.a-options', 'Arena options', '.a-section', ':scope > :not(h2,h3,.a-options)'],
  ['.a-cameras', 'Camera', '.a-stage', 'canvas'],
  ['.a-panels', 'Match panels', '.a-stage', '.a-report'],
  ['.a-periods', 'Period', '.a-stage', 'canvas'],
  ['.a-speeds', 'Playback speed'],
];
const selector = groups.map(([key]) => key).join(',');
const glyphs = {
  Overview: 'grid',
  Offense: 'target',
  Defense: 'shield',
  Shooting: 'arena',
  Advanced: 'predict',
  'Team stats': 'standings',
  Lineups: 'players',
  Analytics: 'predict',
  'Box Score': 'table',
  Plays: 'list',
  'Play-by-play': 'list',
  Player: 'account',
  Players: 'players',
  Teams: 'teams',
  Scoring: 'target',
  'Other stats': 'standings',
  Light: 'light',
  Dark: 'dark',
  System: 'system',
  'Arena Home': 'dashboard',
  Play: 'arena',
  Friends: 'users',
  'My Team': 'teams',
  Leaderboard: 'standings',
  'Watch Live': 'live',
  'Match History': 'replays',
  Profile: 'account',
  'All Friends': 'users',
  'Add Friend': 'signup',
  Broadcast: 'video',
  Tactical: 'compare',
  Courtside: 'arena',
  Statistics: 'standings',
};
const enabled = (b) => !b.disabled && !b.hidden && b.getAttribute('aria-disabled') !== 'true';
const selected = (b) => b.matches('[aria-selected=true],[aria-pressed=true],[aria-current=true]');
const marker = (name) => {
  const el = document.createElement('span');
  el.className = name;
  el.setAttribute('aria-hidden', 'true');
  el.hidden = true;
  return el;
};

export function animatedTabs(
  group,
  {
    label = 'Options',
    panels,
    icons = glyphs,
    duration = 350,
    easing = ease,
    reveal = true,
    activeIndex,
    onSelect,
  } = {}
) {
  const events = new AbortController();
  const listen = (type, fn) =>
    group.addEventListener(type, fn, { signal: events.signal, capture: true });
  const active = marker('at-indicator'),
    hover = marker('at-hover');
  const motion = panelMotion(panels);
  const arena = !group.closest('.rs-studio') && group.closest('#arena');
  const controlled = activeIndex !== undefined;
  group.setAttribute('data-tabs', '');
  if (!group.hasAttribute('role')) group.setAttribute('role', 'group');
  if (!group.hasAttribute('aria-label')) group.setAttribute('aria-label', label);
  let buttons = [],
    current,
    over,
    frame,
    scrollFrame,
    revealFrame,
    refresh = true,
    layout = true;
  const moves = new Map();
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  const resize = new ResizeObserver(() => {
    layout = true;
    schedule();
  });
  resize.observe(group);
  function sync() {
    refresh = false;
    const next = [...group.querySelectorAll(':scope > button')];
    for (const b of buttons) if (!next.includes(b)) resize.unobserve(b);
    buttons = next;
    if (!buttons.length) {
      leave();
      hover.remove();
      active.remove();
      return;
    }
    for (const b of buttons) {
      const glyph = icons?.[b.firstChild?.textContent.trim()];
      if (glyph && !b.querySelector('svg')) b.append(icon(glyph));
      resize.observe(b);
    }
    if (active.parentElement !== group) group.append(hover, active);
    if (over && !buttons.includes(over)) leave();
  }
  function edges() {
    scrollFrame = 0;
    group.toggleAttribute('data-more-left', group.scrollLeft > 1);
    group.toggleAttribute(
      'data-more-right',
      group.scrollLeft + group.clientWidth < group.scrollWidth - 1
    );
  }
  function place(el, target, bounds, animate) {
    const last = moves.get(el);
    if (!target || !target.offsetWidth) {
      last?.travel?.cancel();
      moves.delete(el);
      el.hidden = true;
      return;
    }
    const rect = target.getBoundingClientRect();
    const x = rect.left - bounds.left + group.scrollLeft;
    if (
      last?.button === target &&
      last.width === rect.width &&
      Math.abs(last.x - x) < 0.1 &&
      last.h === target.offsetHeight &&
      last.y === target.offsetTop
    )
      return;
    const prior = last && el.getBoundingClientRect();
    last?.travel?.cancel();
    el.hidden = false;
    el.style.height = target.offsetHeight + 'px';
    el.style.top = target.offsetTop + 'px';
    const travel = slideMarker(
      el,
      group,
      bounds,
      rect,
      x,
      prior,
      animate,
      el === active ? duration : 230,
      easing
    );
    moves.set(el, {
      button: target,
      x,
      width: rect.width,
      h: target.offsetHeight,
      y: target.offsetTop,
      travel,
    });
  }
  // Long calendar jumps must finish with the marker, even across an entire season.
  function revealActive(animate) {
    cancelAnimationFrame(revealFrame);
    const position = moves.get(active);
    if (!position) return;
    const { x, width, travel } = position;
    const start = group.scrollLeft;
    if (x >= start + 12 && x + width <= start + group.clientWidth - 12) return;
    const end = Math.max(
      0,
      Math.min(group.scrollWidth - group.clientWidth, x + (width - group.clientWidth) / 2)
    );
    if (start === end) return;
    function step() {
      const progress =
        animate && travel && !reduced.matches
          ? (travel.effect.getComputedTiming().progress ?? 1)
          : 1;
      group.scrollLeft = start + (end - start) * progress;
      if (progress < 1) revealFrame = requestAnimationFrame(step);
    }
    step();
  }
  listen('wheel', () => cancelAnimationFrame(revealFrame));
  function draw() {
    frame = 0;
    if (refresh) sync();
    const next = controlled
      ? buttons[typeof activeIndex === 'function' ? activeIndex() : activeIndex]
      : buttons.find((b) => (arena ? b.classList.contains('chosen') : selected(b)));
    const focus = next && enabled(next) ? next : buttons.find(enabled);
    for (const b of buttons) {
      const pressed = String(b === next);
      if ((arena || controlled) && b.getAttribute('aria-pressed') !== pressed)
        b.setAttribute('aria-pressed', pressed);
      const index = b === focus ? 0 : -1;
      if (b.tabIndex !== index) b.tabIndex = index;
    }
    if (!group.clientWidth) {
      layout = true;
      leave();
      return;
    }
    const bounds = { left: group.getBoundingClientRect().left + group.clientLeft };
    const changed = current !== next;
    place(active, next, bounds, changed);
    if (over) place(hover, over, bounds, true);
    else if (!buttons.includes(moves.get(hover)?.button)) place(hover, null, bounds, false);
    if (reveal && (changed || layout)) revealActive(changed && current);
    if (changed && current && next && buttons.includes(current))
      motion.enter(buttons.indexOf(next) > buttons.indexOf(current) ? 1 : -1);
    current = next;
    layout = false;
    edges();
  }
  const hit = (e) => buttons.find((b) => b.contains(e.target) && enabled(b));
  listen('pointerover', (e) => {
    const b = hit(e);
    if (!b && e.target.closest('button:disabled')) leave();
    if (!b || over === b || e.pointerType === 'touch') return;
    over?.removeAttribute('data-over');
    over = b;
    b.setAttribute('data-over', '');
    group.setAttribute('data-hovering', '');
    schedule();
  });
  function leave() {
    over?.removeAttribute('data-over');
    over = null;
    group.removeAttribute('data-hovering');
  }
  listen('pointerleave', (e) => {
    if (e.target === group) leave();
  });
  listen('pointercancel', leave);
  listen('pointerdown', (e) => {
    cancelAnimationFrame(revealFrame);
    if (e.pointerType === 'touch') leave();
  });
  listen('scroll', () => {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(edges);
  });
  listen('click', (e) => {
    const b = hit(e);
    if (!b) return;
    if (current && current !== b && group.offsetWidth) motion.capture();
    onSelect?.(buttons.indexOf(b), b);
    schedule();
  });
  listen('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !hit(e)) return;
    const list = buttons.filter(enabled),
      i = list.indexOf(hit(e));
    const b = {
      ArrowLeft: list.at(i - 1),
      ArrowRight: list[(i + 1) % list.length],
      Home: list[0],
      End: list.at(-1),
    }[e.key];
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    b.focus({ preventScroll: true });
    if (!selected(b)) b.click();
  });
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') {
        if (
          r.target !== group ||
          ![...r.addedNodes, ...r.removedNodes].some((n) => n.tagName === 'BUTTON')
        )
          continue;
        refresh = true;
      } else if (r.target.parentNode !== group && r.target !== group) continue;
      else if (r.oldValue === r.target.getAttribute(r.attributeName)) continue;
      schedule();
    }
  });
  observer.observe(group, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeOldValue: true,
    attributeFilter: [
      'aria-selected',
      'aria-pressed',
      'aria-current',
      'aria-disabled',
      'disabled',
      'hidden',
      'class',
    ],
  });
  schedule();
  return {
    update: schedule,
    destroy() {
      events.abort();
      resize.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(revealFrame);
      motion.cancel();
      leave();
      active.remove();
      hover.remove();
      group.removeAttribute('data-tabs');
    },
  };
}

export function mountAnimatedTabs() {
  const instances = new Map();
  function setup(group) {
    if (instances.has(group) || group.closest('[data-tab-exit]')) return;
    const [, label, owner, content, icons] = groups.find(([s]) => group.matches(s));
    const panels = content ? () => group.closest(owner)?.querySelectorAll(content) : null;
    instances.set(group, animatedTabs(group, { label, panels, icons }));
  }
  function discover(node) {
    if (node.matches(selector)) setup(node);
    node.querySelectorAll(selector).forEach(setup);
  }
  discover(document.body);
  const observer = new MutationObserver((records) => {
    // Skip text-only clock ticks and batch dynamically inserted subtrees.
    const roots = new Set();
    let removed = false;
    for (const r of records) {
      if (
        !removed &&
        r.removedNodes.length &&
        (r.removedNodes.length > 1 || r.removedNodes[0].nodeType === 1)
      )
        removed = true;
      for (const n of r.addedNodes) {
        if (
          n instanceof HTMLElement &&
          n.isConnected &&
          !roots.has(n.parentElement) &&
          (n.childElementCount || n.matches(selector))
        )
          roots.add(n);
      }
    }
    roots.forEach(discover);
    if (removed)
      for (const [node, item] of instances)
        if (!node.isConnected) {
          item.destroy();
          instances.delete(node);
        }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  const update = () => instances.forEach((item) => item.update());
  document.fonts?.addEventListener('loadingdone', update);
  return () => {
    observer.disconnect();
    document.fonts?.removeEventListener('loadingdone', update);
    instances.forEach((item) => item.destroy());
    instances.clear();
  };
}
