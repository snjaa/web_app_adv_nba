import { mix, readable, contrast } from '../../js/core/theme.js';

// The reference uses alternate uniform colors where the standard secondary
// would get lost against the court (e.g. Chicago's black, Boston's gold).
const alternates = {
  BOS: ['#006b42', '#b8e4cd'],
  DAL: ['#00538c', '#9cd5ff'],
  CHI: ['#ac1233', '#f9b5c5'],
  GSW: ['#164ca0', '#ffc72c'],
  BKN: ['#202020', '#dadada'],
  SAS: ['#25292e', '#c4ced4'],
};
const navy = '#090b19',
  white = '#ffffff';
export function courtColors(alias, primary, secondary, dark) {
  const [base, trim] = alternates[alias] || [primary, secondary];
  const panel = readable(dark ? mix(base, navy, 0.27) : base, white, 5);
  const seam = mix(panel, navy, 0.79);
  const muted = contrast(trim, panel) < 1.6 || contrast(trim, seam) < 3;
  const accent = readable(muted ? mix(base, white, 0.72) : trim, panel, 3.7);
  return { panel, accent, seam };
}

const artwork = `<svg class="auth-art" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="auth-base" x2=".84" y2="1">
      <stop stop-color="var(--court-light)"/><stop offset=".41" stop-color="var(--court)"/>
      <stop offset="1" stop-color="var(--court-dark)"/>
    </linearGradient>
    <radialGradient id="auth-leather" cx=".34" cy=".22" r=".81">
      <stop stop-color="var(--ball-glint)"/><stop offset=".28" stop-color="var(--ball-light)"/>
      <stop offset=".60" stop-color="var(--ball)"/><stop offset=".88" stop-color="var(--ball-shade)"/>
      <stop offset="1" stop-color="var(--ball-rim)"/>
    </radialGradient>
    <radialGradient id="auth-shade"><stop stop-color="#02030a" stop-opacity=".82"/><stop offset="1" stop-opacity="0"/></radialGradient>
    <pattern id="auth-grain" width="6" height="5.2" patternUnits="userSpaceOnUse">
      <path d="M1.5 .1a1.3 1.3 0 1 0 .01 0M4.5 2.7a1.3 1.3 0 1 0 .01 0" fill="#1a0d00" opacity=".24"/>
      <circle cx="1.5" cy=".89" r=".6" fill="white" opacity=".55"/><circle cx="4.5" cy="3.49" r=".6" fill="white" opacity=".55"/>
    </pattern>
    <clipPath id="auth-orb"><circle r="121"/></clipPath>
    <clipPath id="auth-paint"><path id="auth-wave"/></clipPath>
    <path id="auth-seams" d="M-125 6Q-8 -11 125 5M-8 -125C-54 -84 -44 73 -5 125M-91 -94C-54 -54 -60 61 -90 92M70 -102C-20 -80 -18 86 65 106"/>
  </defs>
  <path id="auth-trail" fill="var(--ball)" stroke="var(--ball)"/>
  <g clip-path="url(#auth-paint)">
    <rect width="100%" height="100%" fill="url(#auth-base)"/>
    <g id="auth-court" opacity=".168" stroke="white" fill="none" stroke-width="1.6">
      <circle r="168"/><circle r="201"/><circle r="256" stroke-dasharray="7 11"/>
      <path d="M-1200 0H1200M-1000 -158H-267Q-114 0-267 158H-1000M1000 -158H267Q114 0 267 158H1000M-480 -700V700M480 -700V700"/>
    </g>
    <text id="auth-stamp" fill="white" text-anchor="middle" letter-spacing="-.045em"></text>
    <g id="auth-hero" fill="white" stroke-linecap="round" stroke-linejoin="round">
      <g id="auth-logo">
        <g transform="translate(56 54) rotate(-21)"><circle r="18" fill="var(--ball)"/>
          <path d="M-17 0H17M0 -17V17M-14 -11Q4 0 -14 11M14 -11Q-4 0 14 11" fill="none" stroke="var(--seam)" stroke-width="2"/>
        </g>
        <text x="84" y="63" font-size="26">COURTSIDE IQ</text>
      </g>
      <g id="auth-tactics" fill="none" stroke="var(--ball)">
        <path d="M5 530Q76 524 107 460Q139 389 75 393Q35 396 56 441Q84 482 142 427L196 377" stroke-width="3" stroke-dasharray="7 10" opacity=".85"/>
        <path d="M414 325Q465 291 458 226L448 242M458 226L471 242" stroke-width="3.5"/>
        <path d="M69 317l20 20m0 -20-20 20M448 493l19 19m0 -19-19 19" stroke="white" stroke-width="4" opacity=".8"/>
        <circle cx="445" cy="375" r="11" stroke-width="4"/>
      </g>
      <text id="auth-title"></text><text id="auth-subtitle" fill="var(--ball)"></text>
    </g>
    <ellipse id="auth-shadow" fill="url(#auth-shade)"/>
    <g id="auth-rings" fill="none">
      <circle r="138" stroke="var(--ball)" vector-effect="non-scaling-stroke" stroke-width="3" stroke-dasharray="145 288"/>
      <circle r="148" stroke="white" vector-effect="non-scaling-stroke" stroke-width="1.5" stroke-dasharray="3 12"/>
    </g>
  </g>
  <g id="auth-basketball">
    <circle r="121" fill="url(#auth-leather)"/>
    <g clip-path="url(#auth-orb)">
      <g id="auth-spin" fill="none">
        <circle r="123" fill="url(#auth-grain)" opacity=".55"/>
        <use href="#auth-seams" stroke="white" stroke-width="7" opacity=".23" transform="translate(0 1.5)"/>
        <use href="#auth-seams" stroke="var(--groove)" stroke-width="6"/>
        <use href="#auth-seams" stroke="var(--seam)" stroke-width="2" opacity=".72" transform="translate(0 1)"/>
      </g>
      <path d="M-115 -34A120 120 0 0 1 89 -80" fill="none" stroke="white" stroke-width="4" opacity=".35"/>
    </g>
  </g>
</svg>`;

const ease = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
function attrs(node, values) {
  for (const [key, value] of Object.entries(values)) node.setAttribute(key, value);
}

export function createAuthVisual(stage, home) {
  stage.insertAdjacentHTML('beforeend', artwork);
  const svg = stage.querySelector('.auth-art');
  const art = Object.fromEntries(
    [...svg.querySelectorAll('[id]')].map((node) => [node.id.slice(5), node])
  );
  let palette;
  function theme() {
    const root = document.documentElement;
    const styles = getComputedStyle(root);
    const color = (key) =>
      styles.getPropertyValue('--team-' + key).trim() ||
      styles.getPropertyValue('--fan-' + key).trim();
    const { panel, accent, seam } = courtColors(
      root.dataset.club,
      color('primary'),
      color('secondary'),
      root.dataset.theme === 'dark'
    );
    const paint = {
      court: panel,
      'court-light': mix(panel, white, 0.08),
      'court-dark': mix(panel, navy, 0.68),
      ball: accent,
      'ball-glint': mix(accent, white, 0.62),
      'ball-light': mix(accent, white, 0.1),
      'ball-shade': mix(accent, seam, 0.39),
      'ball-rim': mix(accent, seam, 0.7),
      seam,
      groove: mix(seam, '#000000', 0.4),
    };
    for (const [key, value] of Object.entries(paint)) stage.style.setProperty('--' + key, value);
    art.stamp.textContent = root.dataset.club || 'IQ';
    const tokens = ['--surface', '--surface-soft', '--text', '--text-muted', '--line'];
    palette = { paint, form: tokens.map((key) => [key, styles.getPropertyValue(key)]) };
    return palette;
  }

  let w, h, mobile, wide, split, scale, side;
  function resize(width, height, portrait) {
    w = width;
    h = height;
    mobile = portrait;
    wide = mobile ? w : w * 0.545;
    split = mobile ? Math.min(h * 0.4, w * 0.78, 390) : 0;
    scale = mobile ? Math.min(w / 540, split / 225) : Math.min(wide / 530, h / 616);
    stage.style.setProperty('--split', split + 'px');
    attrs(svg, { viewBox: `0 0 ${w} ${h}` });
    attrs(art.stamp, {
      x: w / 2,
      y: h * 0.52 + Math.min(w * 0.236, h * 0.34),
      'font-size': Math.min(w * 0.72, h * 1.04),
    });
    art.tactics.style.display = mobile ? 'none' : '';
    side = null;
  }
  function headline(right) {
    side = right;
    const x = mobile ? 30 : 40;
    const typeScale = mobile ? 1 : 0.89;
    const top = mobile ? split / scale : 0;
    const size = mobile ? (right ? 37 : 44) : right ? 65 : 75;
    art.title.textContent = right ? 'Pick your team.' : 'My game.';
    art.subtitle.textContent = right ? 'Make it yours.' : 'My people.';
    const text = { x: x / typeScale, 'font-size': size, transform: `scale(${typeScale} 1)` };
    attrs(art.title, { ...text, y: mobile ? top * 0.59 : 151 });
    attrs(art.subtitle, { ...text, y: mobile ? top * 0.59 + size * 1.14 : 218 });
    attrs(art.logo, { transform: mobile ? `translate(0 ${top * 0.27 - 45}) scale(.82)` : '' });
    const left = mobile ? 0 : (right ? w - wide : 0) + wide / 2 - scale * 270;
    const y = mobile ? split * 0.27 : h / 2 - scale * 254;
    Object.assign(home.style, {
      left: left + scale * x * 0.72 + 'px',
      top: y - 24 + 'px',
      width: Math.min(w * 0.49, scale * 225) + 'px',
    });
  }

  // t is the absolute position on one reversible timeline. Distance from
  // either endpoint drives the same contact, flight and reveal curves.
  function draw(t, dx = 0, dy = 0) {
    const right = t >= 0.5;
    if (side !== right) headline(right);
    const q = Math.min(t, 1 - t),
      motion = ease(t),
      edge = ease(q / 0.395),
      reveal = ease((q - 0.18) / 0.19);
    const wave = 4 * edge * (1 - edge),
      bow = wave * (mobile ? w : h) * 0.32;
    const end = mobile ? split + (h - split + 65) * edge : wide + (w - wide + 70) * edge;
    const d = mobile
      ? `M-1 -1H${w + 1}V${end}Q${w / 2} ${end + bow} -1 ${end}Z`
      : `M-1 -1H${end}Q${end + bow} ${h * 0.48} ${end} ${h + 1}H-1Z`;
    const transform = !mobile && right ? `translate(${w} 0) scale(-1 1)` : '';
    attrs(art.wave, { d, transform });
    attrs(art.trail, { d, transform, opacity: wave, 'stroke-width': wave * 60 });
    const cx = mobile ? w / 2 : wide / 2 + (w - wide) * motion;
    const startY = mobile ? split * 0.57 : h * 0.5 + 107 * scale;
    const cy = h / 2 + ((mobile ? split * 0.6 : startY) - h / 2) * (1 - ease(q * 2));
    attrs(art.court, {
      transform: `translate(${cx} ${cy}) rotate(${-24 + 42 * motion}) scale(${scale + 0.35 * reveal})`,
    });
    attrs(art.stamp, { opacity: reveal * 0.16 });
    const hx = mobile
      ? 0
      : (right ? w - wide : 0) + wide / 2 - scale * 270 + (right ? 1 : -1) * edge * 80;
    attrs(art.hero, {
      opacity: 1 - ease(q / 0.235),
      transform: `translate(${hx} ${mobile ? 0 : h / 2 - scale * 308}) scale(${scale})`,
    });

    const contact = 0.232,
      drop = ease(q / contact);
    const flight = Math.max(0, (q - contact) / (0.5 - contact)),
      loft = 1 - (1 - flight) ** 2;
    const hit = Math.max(0, 1 - Math.abs(q - contact) / 0.037) ** 2;
    const rest = mobile ? Math.min(w * 0.19, split * 0.32) : 133 * scale;
    const radius = rest * (1 - 0.14 * drop) + (Math.min(h * 0.337, w * 0.386) - rest * 0.86) * loft;
    const floor = mobile ? split * 0.94 + (h * 0.915 - split * 0.94) * ease(q / 0.32) : h * 0.93;
    const x = (mobile ? w * (0.756 - 0.476 * drop + 0.22 * loft) : cx) + dx;
    const y =
      (q <= contact
        ? startY + (floor - radius - startY) * (q / contact) ** 2
        : floor - radius - (floor - radius - h * 0.477) * loft) + dy;
    const height = Math.max(0, (floor - y - radius) / h);
    attrs(art.shadow, {
      cx: x,
      cy: floor,
      rx: radius * (0.95 - 0.95 * height + 0.13 * hit),
      ry: radius * 0.14,
      opacity: 0.74 - 0.34 * loft + 0.18 * hit - height,
    });
    attrs(art.rings, {
      opacity: loft * 0.53,
      transform: `translate(${x} ${y}) rotate(${-170 + 350 * motion}) scale(${radius / 121})`,
    });
    attrs(art.basketball, {
      transform: `translate(${x} ${y + radius * hit * 0.115}) scale(${(radius / 121) * (1 + 0.12 * hit)} ${(radius / 121) * (1 - 0.115 * hit)})`,
    });
    attrs(art.spin, { transform: `rotate(${-28 + 368 * motion + dx * 0.64})` });
    return { right, opacity: 1 - ease((q - 0.09) / 0.25), edge };
  }
  return {
    resize,
    draw,
    theme,
    art,
    get palette() {
      return palette;
    },
  };
}
