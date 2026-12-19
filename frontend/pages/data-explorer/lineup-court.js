import { tiltCard } from '../../js/core/cardTilt.js';
import { roles } from './lineup-model.js';

// Only static artwork goes into the SVG template. Player data is set via textContent.
const markings = `
<svg class="lc-floor" viewBox="0 0 1240 410" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <pattern id="lc-wood" width="180" height="48" patternUnits="userSpaceOnUse">
      <rect width="180" height="17" fill="white" opacity=".022"/>
      <path d="M0 0h180M0 17h180M0 32h180M55 0v17M147 17v15M89 32v16" stroke="white" stroke-opacity=".035"/>
    </pattern>
    <g id="lc-end">
      <path d="M20 39H131 C388 39 388 371 131 371H20"/>
      <path d="M20 135H220V275H20Z" fill="currentColor" fill-opacity=".12"/>
      <path d="M220 150a55 55 0 0 1 0 110M65 161v88M65 205h11M79 173a32 32 0 1 1 0 64"/>
      <circle cx="84" cy="205" r="8"/><path d="M220 150a55 55 0 0 0 0 110" stroke-dasharray="5 5"/>
    </g>
    <linearGradient id="lc-kit-a" x2=".96" y2=".35">
      <stop stop-color="color-mix(in srgb,var(--lc-home) 64%,var(--lc-dark))"/>
      <stop offset=".45" stop-color="var(--lc-home-print)"/><stop offset="1" stop-color="var(--lc-home)"/>
    </linearGradient>
    <linearGradient id="lc-kit-b" x2=".93" y2=".46">
      <stop stop-color="color-mix(in srgb,var(--lc-away) 92%,var(--lc-ink))"/>
      <stop offset=".44" stop-color="color-mix(in srgb,var(--lc-away) 77%,white)"/><stop offset="1" stop-color="var(--lc-away)"/>
    </linearGradient>
    <path id="lc-shirt" d="M-28 -30L-13 -36Q0 -28 13 -36L28 -30Q25 -9 36 -3L34 34H-34L-36 -3Q-25 -9 -28 -30Z"/>
  </defs>
  <g class="lc-lines">
    <rect width="1240" height="410" fill="url(#lc-wood)"/>
    <g fill="none" stroke="white" stroke-opacity=".23" stroke-width="2">
      <rect x="20" y="20" width="1200" height="370" rx="4" stroke-opacity=".1"/>
      <path d="M620 20v370"/>
      <use href="#lc-end" color="var(--lc-home-trim)"/>
      <use href="#lc-end" transform="translate(1240 0) scale(-1 1)" color="var(--lc-away)"/>
    </g>
  </g>
</svg>
<div class="lc-center" aria-hidden="true"><b>VS</b></div>`;

function jersey(player) {
  const kit = document.createElement('span');
  kit.className = 'lc-kit';
  kit.setAttribute('aria-hidden', 'true');
  kit.innerHTML = `<svg viewBox="-42 -39 84 74">
    <ellipse cy="32" rx="36" ry="4" fill="#070b10" opacity=".34"/>
    <use href="#lc-shirt" class="lc-shirt"/>
    ${
      player
        ? `<path d="M-35 -3L-26 2L-25 34H-34ZM35 -3L26 2L25 34H34Z" fill="var(--edge)" opacity=".69"/>
      <path d="M-28 -30Q-25 -9 -36 -3M28 -30Q25 -9 36 -3M-13 -36Q0 -13 13 -36" fill="none" stroke="var(--trim)" stroke-width="3"/>
      <path d="M-12 -34Q0 -28 12 -34Q0 -16 -12 -34Z" fill="var(--edge)"/>
      <path d="M-29 -5V29M29 -5V29" stroke="var(--seam)" stroke-width="1.3"/>
      <path class="lc-pins" d="M-23 -20V32M23 -20V32M-19 -20V32M19 -20V32" stroke="var(--edge)" stroke-opacity=".28" stroke-width="1.25"/>
      <text y="22" text-anchor="middle"></text>`
        : '<path d="M-9 4H9M0 -5V13" stroke="white" stroke-width="3" stroke-linecap="round"/>'
    }
  </svg><span class="lc-plate"></span>`;
  if (player) kit.querySelector('text').textContent = player.number;
  const plate = kit.lastElementChild;
  plate.textContent = player?.surname || 'Add player';
  if (plate.textContent.length > 11) plate.classList.add('lc-long');
  if (player?.surname.length > 16) {
    const initials = player.name
      .split(/[\s-]+/)
      .map((part) => part[0])
      .join('');
    if (initials.length >= 2) plate.dataset.short = initials;
  }
  return kit;
}

function showTip(tip, slot, player) {
  if (!player || !tip.showPopover || slot.closest('#compare').querySelector('dialog[open]')) return;
  const [name, detail, stats] = tip.children;
  name.textContent = player.name;
  detail.textContent = player.detail;
  stats.textContent = player.stats.join('  ·  ');
  tip.showPopover();
  positionTip(tip, slot);
}

function positionTip(tip, slot) {
  const rect = slot.getBoundingClientRect();
  const left = Math.max(
    8,
    Math.min(innerWidth - tip.offsetWidth - 8, rect.left + (rect.width - tip.offsetWidth) / 2)
  );
  const above = rect.top - tip.offsetHeight - 16;
  tip.style.left = left + 'px';
  tip.style.top =
    Math.max(
      8,
      Math.min(innerHeight - tip.offsetHeight - 8, above > 8 ? above : rect.bottom + 12)
    ) + 'px';
}

export function createCourt(players, choose) {
  const court = document.createElement('div');
  court.className = 'lc-court';
  court.innerHTML =
    markings +
    '<div class="lc-tip" popover="manual" role="tooltip"><strong></strong><span></span><b></b></div>';
  const tip = court.querySelector('.lc-tip');
  function hideTip() {
    if (tip.matches(':popover-open')) tip.hidePopover();
  }
  function refreshTip() {
    if (!tip.matches(':popover-open')) return;
    const slot = court.querySelector('.lc-slot:hover, .lc-slot:focus-visible');
    if (slot) positionTip(tip, slot);
    else hideTip();
  }
  const sides = ['A', 'B'].map((letter, index) => {
    const side = document.createElement('div');
    side.className = 'lc-side lc-' + letter;
    side.innerHTML = `<div class="lc-count">SIDE ${letter}<span></span></div>`;
    court.append(side);
    const slots = roles.map((role, i) => {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'lc-slot lc-' + role;
      slot.setAttribute('aria-haspopup', 'dialog');
      const layer = document.createElement('span');
      layer.className = 'lc-layer';
      slot.append(tiltCard(layer));
      slot.onclick = () => {
        hideTip();
        choose(index, i);
      };
      slot.onpointerenter = (e) => {
        if (e.pointerType !== 'touch' && matchMedia('(hover:hover)').matches)
          showTip(tip, slot, players.get(slot.dataset.id));
      };
      slot.onfocus = () => {
        if (slot.matches(':focus-visible')) showTip(tip, slot, players.get(slot.dataset.id));
      };
      slot.onblur = slot.onpointerleave = hideTip;
      slot.onkeydown = (e) => {
        if (e.key === 'Escape') hideTip();
      };
      side.append(slot);
      return (id, animate) => {
        if (slot.dataset.id === (id || '')) return;
        const player = players.get(id);
        slot.dataset.id = id || '';
        slot.setAttribute(
          'aria-label',
          `Side ${letter}, ${role}, ${player ? 'replace ' + player.name + ', ' + player.detail + ', ' + player.stats.join(', ') : 'add player'}`
        );
        const incoming = jersey(player);
        incoming.classList.toggle('lc-empty', !player);
        const old = layer.lastElementChild;
        if (!animate || !old) return layer.replaceChildren(incoming);
        layer.replaceChildren(old, incoming);
        old.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(7px) scale(.92)' }], {
          duration: 175,
          easing: 'ease-out',
          fill: 'both',
        }).onfinish = () => old.remove();
        incoming.animate(
          [
            { opacity: 0, transform: 'translateY(9px) scale(.95)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 290, delay: 160, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards' }
        );
      };
    });
    return (ids, animate) => {
      side.querySelector('.lc-count span').textContent = ids.filter(Boolean).length + ' / 5';
      slots.forEach((set, i) => set(ids[i], animate));
    };
  });
  return {
    court,
    hideTip,
    refreshTip,
    update(lineups, animate) {
      hideTip();
      sides.forEach((set, i) => set(lineups[i], animate));
    },
  };
}
