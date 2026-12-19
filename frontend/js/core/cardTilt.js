// The untransformed grid cell owns hit testing. Only its inner surface moves.
export function tiltCard(card, accent) {
  const track = document.createElement('div');
  const surface = document.createElement('div');
  track.className = 'tilt-track';
  surface.className = 'tilt-surface';
  if (accent) track.style.setProperty('--card-accent', accent);
  surface.append(card);
  track.append(surface);
  return track;
}

const maxTilt = 10;
const returnMs = 400;
const motion = matchMedia(
  '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
);
const moving = new Map();
let active, frame;

function reset(track) {
  moving.delete(track);
  track.firstElementChild?.removeAttribute('style');
  track.classList.remove('is-tilting', 'is-moving');
  if (track === active) {
    active = null;
    observer.disconnect();
  }
}

// Also handles removal or a view being hidden while the pointer is stationary.
const observer = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries) {
    if (target === active && !contentRect.width) reset(target);
  }
});

function schedule() {
  if (!frame) frame = requestAnimationFrame(update);
}

function leave() {
  if (!active) return;
  const state = moving.get(active);
  state.release = { time: performance.now(), x: state.x, y: state.y, lift: state.lift };
  observer.disconnect();
  active = null;
  schedule();
}

function follow(event) {
  if (!motion.matches || event.pointerType === 'touch') return;
  const track = event.target.closest('.tilt-track');
  if (track !== active) leave();
  if (!track) return;
  if (!active) {
    active = track;
    observer.observe(track);
    if (!moving.has(track)) moving.set(track, { x: 0, y: 0, lift: 0 });
  }
  const state = moving.get(track);
  state.release = null;
  state.clientX = event.clientX;
  state.clientY = event.clientY;
  measureActive();
}

function measureActive() {
  if (!active) return;
  moving.get(active).dirty = true;
  schedule();
}

const normalize = (value) => Math.max(-1, Math.min(1, 2 * value - 1));

function update(now) {
  frame = 0;
  // At most one layout read, before any writes, even during rapid pointer moves.
  const current = moving.get(active);
  if (current?.dirty) {
    const rect = active.getBoundingClientRect();
    if (!rect.width || !rect.height) reset(active);
    else {
      current.toX = normalize((current.clientX - rect.left) / rect.width);
      current.toY = normalize((current.clientY - rect.top) / rect.height);
      current.dirty = false;
      current.settled = false;
    }
  }

  for (const [track, state] of moving) {
    if (!track.isConnected) {
      reset(track);
      continue;
    }
    const { release, toX, toY } = state;
    if (!release && state.settled) continue;
    let settled = false;
    if (release) {
      const remaining = Math.min(1, 1 - (now - release.time) / returnMs);
      if (remaining <= 0) {
        reset(track);
        continue;
      }
      const ease = remaining ** 3;
      state.x = release.x * ease;
      state.y = release.y * ease;
      state.lift = release.lift * ease;
    } else {
      // Time-based damping keeps the same feel at different refresh rates.
      const dt = Math.min(40, now - (state.last ?? now - 16));
      const blend = 1 - Math.exp(-dt / 52);
      state.x += (toX - state.x) * blend;
      state.y += (toY - state.y) * blend;
      state.lift += (1 - state.lift) * blend;
      settled = Math.max(Math.abs(toX - state.x), Math.abs(toY - state.y), 1 - state.lift) < 0.001;
      if (settled) Object.assign(state, { x: toX, y: toY, lift: 1 });
    }
    state.last = now;
    state.settled = settled;
    const { x, y, lift } = state;
    // rotate3d normalizes the axis, so even diagonal input stays within 10°.
    const angle = Math.min(1, Math.hypot(x, y)) * maxTilt;
    const style = track.firstElementChild.style;
    style.setProperty('--tilt-x', x);
    style.setProperty('--tilt-y', y);
    style.setProperty('--tilt-intensity', lift);
    style.setProperty('--tilt-angle', angle + 'deg');
    track.classList.add('is-tilting');
    track.classList.toggle('is-moving', !settled);
    if (!settled) schedule();
  }
}

function clear() {
  cancelAnimationFrame(frame);
  frame = 0;
  for (const track of moving.keys()) reset(track);
}

// A single listener set covers all current and future cards.
document.addEventListener('click', (event) => {
  // The projected surface can expose a few pixels of the original hit area.
  if (event.target.matches('.tilt-track')) {
    event.target.querySelector('.api-player, .api-team-select')?.click();
  }
});
document.addEventListener('pointerover', follow);
document.addEventListener('pointermove', follow, { passive: true });
document.addEventListener('pointerout', (event) => {
  if (active && !active.contains(event.relatedTarget)) leave();
});
document.addEventListener('pointercancel', leave);
document.addEventListener('scroll', measureActive, { passive: true });
window.addEventListener('resize', measureActive);
window.addEventListener('blur', clear);
document.addEventListener('visibilitychange', clear);
motion.addEventListener('change', clear);
