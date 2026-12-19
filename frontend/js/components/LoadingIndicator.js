import { h, element, useMemo } from '../core/runtime.js';

let serial = 0;
function graphic() {
  // Only static geometry and locally generated IDs enter the SVG markup.
  const id = 'dribble-' + ++serial;
  const art = document.createElement('span');
  art.className = 'dribble-art';
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = `
    <span class="dribble-floor"></span><span class="dribble-ring"></span>
    <span class="dribble-flight">
      <svg viewBox="0 0 100 100" focusable="false" aria-hidden="true">
        <defs>
          <radialGradient id="${id}" cx="30%" cy="22%" r="82%">
            <stop stop-color="var(--loader-highlight)" stop-opacity=".55"/>
            <stop offset=".43" stop-color="var(--loader-ball)" stop-opacity="0"/>
            <stop offset="1" stop-color="var(--loader-shade)" stop-opacity=".73"/>
          </radialGradient>
          <clipPath id="${id}-edge"><circle cx="50" cy="50" r="47"/></clipPath>
        </defs>
        <circle cx="50" cy="50" r="47" fill="var(--loader-ball)"/>
        <g clip-path="url(#${id}-edge)">
          <circle cx="50" cy="50" r="47" fill="url(#${id})"/>
          <g class="dribble-spin" stroke="var(--loader-seam)" stroke-width="4.2" fill="none">
            <path d="M50 2 Q33 48 50 98 M2 50 Q45 65 98 50"/>
            <path d="M14 13 C45 32 40 79 16 87 M86 13 C53 33 58 81 86 87"/>
          </g>
        </g>
        <circle cx="50" cy="50" r="47" fill="none" stroke="var(--loader-edge)" stroke-width="3"/>
      </svg>
    </span>`;
  return art;
}

export function LoadingIndicator({
  size = 'medium',
  variant = 'section',
  message = 'Loading…',
  accessibleLabel,
  className = '',
  delay = 200,
} = {}) {
  const art = useMemo(graphic, []);
  return h(
    'span',
    {
      className: 'dribble ' + className,
      'data-size': size,
      'data-variant': variant,
      role: 'status',
      'aria-label': accessibleLabel,
      'aria-live': 'polite',
      'aria-atomic': true,
      style: { '--dribble-delay': Math.max(0, delay) + 'ms' },
    },
    art,
    h('span', { className: 'dribble-label' }, message || accessibleLabel || 'Loading…')
  );
}

export const loader = (message, options = {}) => element(LoadingIndicator, { message, ...options });

// A completion only owns its own node, even if a new operation reused the host.
const running = new WeakMap();
export function beginLoading(host, message, options = {}) {
  running.get(host)?.();
  const indicator = loader(message, options);
  host.setAttribute('aria-busy', 'true');
  host.append(indicator);
  function finish() {
    if (running.get(host) !== finish) return;
    indicator.remove();
    host.setAttribute('aria-busy', 'false');
    running.delete(host);
  }
  running.set(host, finish);
  return finish;
}

export function busyButton(button, message) {
  const label = document.createElement('span');
  label.className = 'dribble-caption';
  label.setAttribute('aria-hidden', 'true');
  label.append(...button.childNodes);
  button.append(label);
  button.disabled = true;
  const finish = beginLoading(button, message, { size: 'xs', variant: 'button' });
  return () => {
    finish();
    label.replaceWith(...label.childNodes);
    button.disabled = false;
  };
}

// Only large, standalone portraits need an indicator. A grid shares one loader.
export function watchPortrait(host, image) {
  if (image.complete) return;
  const finish = beginLoading(host, 'Loading portrait…', { size: 'small', variant: 'overlay' });
  const deadline = setTimeout(stop, 12000);
  function stop() {
    clearTimeout(deadline);
    image.removeEventListener('load', stop);
    image.removeEventListener('error', stop);
    finish();
  }
  image.addEventListener('load', stop);
  image.addEventListener('error', stop);
  return stop;
}
