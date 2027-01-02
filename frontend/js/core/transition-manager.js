export const primary = [
  ['dashboard', 'Home'],
  ['arena', 'Arena'],
  ['replays', 'Replay'],
  ['players', 'Players'],
  ['teams', 'Teams'],
  ['draft', 'Draft'],
];
export const explore = ['live', 'standings', 'duel', 'compare', 'predict', 'membership'];
function order(id) {
  const index = primary.findIndex(([route]) => route === id);
  return index >= 0
    ? index
    : explore.includes(id)
      ? primary.length
      : id === 'account'
        ? primary.length + 1
        : -1;
}
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const ease = 'cubic-bezier(.22,1,.36,1)';
let stopSlide, reveal, pending, pulse;
const motion = () => !reduced.matches && !document.hidden && !!root.animate;

export function flushTheme() {
  pending?.();
}
export function settle() {
  stopSlide?.();
  pending?.();
  if (reveal) {
    reveal.skipTransition();
    reveal = null;
    delete root.dataset.themeReveal;
  }
}
export function watchTransitions(signal) {
  window.addEventListener('resize', settle, { signal });
  // A captured root can temporarily receive clicks for the entire document.
  // Only forward hits inside the visible, unobscured masthead controls.
  document.addEventListener(
    'click',
    (event) => {
      if (!reveal || event.target !== root || document.querySelector('dialog[open]')) return;
      const contains = (element) => {
        const r = element.getBoundingClientRect();
        return (
          r.width &&
          r.height &&
          event.clientX >= r.left &&
          event.clientX < r.right &&
          event.clientY >= r.top &&
          event.clientY < r.bottom
        );
      };
      const panel = document.querySelector('#iq-customize-panel:not([hidden])');
      if (panel && contains(panel)) {
        const hit = Array.from(panel.querySelectorAll('button,input')).find(
          (el) => contains(el) && (!el.closest('.iq-scroll') || contains(el.closest('.iq-scroll')))
        );
        if (hit) {
          if (hit.matches('input')) settle();
          hit.focus({ preventScroll: true });
          hit.click();
        }
        return;
      }
      const header = document.querySelector('.iq-header');
      if (!contains(header) && !contains(header.querySelector('.iq-tabs'))) return;
      const control = Array.from(
        header.querySelectorAll('.brand, .iq-tabs button, .iq-actions button')
      ).find((el) => contains(el) && (!el.closest('.iq-tabs') || contains(el.parentElement)));
      if (!control) return;
      settle();
      control.focus({ preventScroll: true });
      control.click();
    },
    { signal }
  );
  window.addEventListener('pagehide', settle, { signal });
  document.addEventListener('visibilitychange', settle, { signal });
  reduced.addEventListener('change', settle, { signal });
}

// Animate the mounted views. The outgoing panel leaves layout immediately.
export function changePage(from, to, commit) {
  settle();
  const left = order(from),
    right = order(to);
  const dir = Math.sign(right - left) || Math.sign(explore.indexOf(to) - explore.indexOf(from));
  const old = document.getElementById(from),
    next = document.getElementById(to);
  const slide =
    motion() && dir && left >= 0 && right >= 0 && old?.classList.contains('active') && next;
  const box = slide && old.getBoundingClientRect();
  commit();
  if (!slide || !next.classList.contains('active')) return;
  old.inert = true;
  old.dataset.iqOutgoing = '';
  old.style.setProperty('--iq-top', box.top + 'px');
  old.style.setProperty('--iq-left', box.left + 'px');
  old.style.setProperty('--iq-width', box.width + 'px');
  const at = (x) => ({ transform: 'translateX(' + x + '%) scale(.99)', opacity: 0 });
  const normal = { transform: 'translateX(0) scale(1)', opacity: 1 };
  const out = old.animate([normal, { ...at(-dir * 5), offset: 0.58 }, at(-dir * 5)], {
    duration: 350,
    easing: ease,
    fill: 'both',
  });
  const incoming = next.animate(
    [at(dir * 7), { ...at(dir * 3), offset: 0.54, opacity: 0.96 }, normal],
    { duration: 410, easing: ease }
  );
  const clear = () => {
    if (stopSlide !== clear) return;
    stopSlide = null;
    old.inert = false;
    delete old.dataset.iqOutgoing;
    for (const key of ['top', 'left', 'width']) old.style.removeProperty('--iq-' + key);
    out.cancel();
    incoming.cancel();
  };
  stopSlide = clear;
  incoming.finished.then(clear, clear);
}

export function revealTheme(apply) {
  settle();
  let applied = false;
  const commit = () => {
    if (applied || pending !== commit) return;
    pending = null;
    applied = true;
    apply();
  };
  pending = commit;
  const button = document.getElementById('iq-customize');
  if (!button?.offsetWidth || !motion()) return commit();
  function start() {
    if (pending !== commit) return;
    const rect = button.getBoundingClientRect(),
      x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    const radius =
      Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
    pulse?.cancel();
    pulse = button
      .querySelector('svg')
      .animate(
        [{ transform: 'none' }, { transform: 'rotate(24deg) scale(1.18)' }, { transform: 'none' }],
        { duration: 300, easing: ease }
      );
    if (!document.startViewTransition || !CSS.supports('clip-path', 'circle(1px)')) {
      commit();
      document
        .querySelector('.masthead')
        .animate([{ opacity: 0.85 }, { opacity: 1 }], { duration: 150 });
      return;
    }
    root.dataset.themeReveal = '';
    let tx;
    try {
      tx = reveal = document.startViewTransition(commit);
    } catch {
      delete root.dataset.themeReveal;
      commit();
      return;
    }
    tx.ready
      .then(() => {
        if (tx !== reveal) return;
        const circle = (r) => 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)';
        root.animate(
          { clipPath: [circle(0), circle(radius)] },
          {
            duration: 850,
            easing: 'cubic-bezier(.65,0,.2,1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => tx.skipTransition());
    const done = () => {
      if (tx !== reveal) return;
      reveal = null;
      delete root.dataset.themeReveal;
      commit();
    };
    tx.finished.then(done, done);
  }
  start();
}
