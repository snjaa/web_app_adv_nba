import { states, playerState } from './performance.js';
import { esc, icon } from './broadcast.js';
// Illustrated paths adapted from the supplied Courtside Player Focus reference.
const art = {
  fire: `<g class="flicker"><path fill="#ff4d20" stroke="#a9370e" stroke-width="1.4" d="M-22 13C-37-3-21-24-27-38Q-16-34-15-23C-10-37 4-44-3-61Q19-49 16-26Q23-31 24-39C37-17 31 5 21 14Z"/><path fill="#ff9e16" d="M-22 10Q-32-3-19-26L-16-14C-14-30 3-33 4-50Q13-38 10-23Q11-12 23-28Q30 0 20 10Z"/><path class="innerflame" fill="#fff176" d="M-19 9Q-24-11-8-25L-7-17Q1-25 4-36L9-15Q15-15 18-20L18 10Z"/></g>
<g fill="#ffaf25" stroke="#ff581e" stroke-width="1"><circle class="ember" cx="-14" cy="-45" r="3"/><circle class="ember delayed" cx="22" cy="-49" r="2.6"/><circle class="ember" cx="-29" cy="-18" r="2"/></g>`,
  drops: `<g transform="translate(22 -31) rotate(26)"><g class="sweat"><path d="M0-18C-4-10-11-3-11 4A11 11 0 0 0 11 4Q11-2 0-18" fill="#28baff" stroke="#064670" stroke-width="2"/><path d="M-5-3Q-11 7-2 10" stroke="#d5fcff" stroke-width="3.5" fill="none" stroke-linecap="round"/></g></g>
<g transform="translate(38 -15) scale(.67) rotate(48)"><g class="sweat delayed"><path d="M0-18C-4-10-11-3-11 4A11 11 0 0 0 11 4Q11-2 0-18" fill="#47d8ff" stroke="#064670" stroke-width="2.5"/><path d="M-5-3Q-11 7-2 10" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/></g></g>`,
  bolt: `<g class="electric" stroke-linejoin="round"><path d="M24-53L5-26H17L12-9L39-38H24L33-53Z" fill="#56f6cb" stroke="#0b463e" stroke-width="3.6"/><path d="M25-50L11-29H21L18-20L32-35H21L28-50Z" fill="#e2fff1"/><path stroke="#0b655b" stroke-width="2" fill="#6bf4c8" d="M40-27L31-15H37L34-6L48-21H41L45-27Z"/></g>`,
  glass: `<g class="shine"><path d="M20-52Q23-36 36-34Q23-31 20-16Q17-31 4-34Q17-36 20-52Z" fill="#c298ff" stroke="#50218d" stroke-width="2.4"/><path d="M20-44L23-36L28-34L22-31L20-24L18-31L12-34L18-37Z" fill="white"/></g><path class="shine delayed" d="M37-27L40-20L47-17L40-14L37-7L34-14L27-17L34-20Z" fill="#ffda68" stroke="#8d5200" stroke-width="2"/>`,
  shield:
    '<g class="shine"><path fill="#2173e9" stroke="#c0eeff" stroke-width="3" d="M0 -56L21 -49Q22 -22 0 -13Q-22 -22 -21 -49Z"/><path d="M0 -52L16 -46Q17 -26 0 -18Z" fill="#09429c"/><path d="M-10 -37L-3 -30L10 -43" fill="none" stroke="white" stroke-width="4"/></g>',
  crown:
    '<g class="shine"><path d="M-25 -51L-11 -39L0 -57L11 -39L25 -51L20 -25H-20Z" fill="#ffb318" stroke="#fff1a0" stroke-width="3"/><path d="M-18 -31L-22 -44L-12 -36L0 -51V-31Z" fill="#ffed68"/><path fill="#ff603b" d="M0 -43L5 -37L0 -31L-5 -37Z"/><path stroke="#fff6b2" stroke-width="3" d="M-19 -20H19"/></g>',
  ice:
    '<g stroke="#70cef7" stroke-linecap="round" fill="none">' +
    [
      [-10, -38, 1],
      [22, -25, 0.64],
      [-32, -14, 0.55],
    ]
      .map(
        ([x, y, k]) =>
          '<g transform="translate(' +
          x +
          ' ' +
          y +
          ') scale(' +
          k +
          ')"><g class="flake">' +
          Array.from(
            { length: 6 },
            (_, i) =>
              '<path transform="rotate(' +
              i * 60 +
              ')" stroke-width="3.4" d="M0 0V-16M-5 -12L0 -7L5 -12"/>'
          ).join('') +
          '<circle r="4" fill="white"/></g></g>'
      )
      .join('') +
    '</g>',
};
const boxes = {
  fire: '-39 -66 78 86',
  drops: '6 -51 49 52',
  bolt: '2 -57 51 55',
  glass: '1 -55 51 53',
  shield: '-26 -58 52 52',
  crown: '-29 -64 58 58',
  ice: '-42 -58 78 60',
};
const sparks =
  '<g fill="currentColor"><circle class="ember" cx="-22" cy="-39" r="2.6"/><circle class="ember delayed" cx="27" cy="-42" r="3"/><circle class="ember" cy="-47" r="2"/></g>';
art.bolt += sparks;
art.crown += sparks;
const glyph = ({ key }) =>
  '<svg aria-hidden="true" class="pf-glyph" viewBox="' + boxes[key] + '">' + art[key] + '</svg>';

export function fxControls(root, g, ui, select, refresh) {
  root.classList.remove('pf-off');
  const bar = document.createElement('div');
  bar.className = 'pf-bar';
  bar.innerHTML =
    '<div><button aria-pressed="true" class="pf-toggle">Player FX <i></i></button><button class="pf-help">Effect Guide</button></div><div class="pf-signals"></div>';
  const deck = root.querySelector('.rs-deck');
  if (ui.live) {
    deck.after(bar);
    try {
      ui.fx = localStorage.getItem('courtside.live.fx') !== 'off';
    } catch {}
    bar.querySelector('.pf-toggle').setAttribute('aria-pressed', ui.fx);
    root.classList.toggle('pf-off', !ui.fx);
  } else deck.before(bar);
  const guide = document.createElement('dialog');
  guide.className = 'pf-guide';
  guide.setAttribute('aria-label', 'Effect Guide');
  guide.innerHTML =
    '<button aria-label="Close effect guide">' +
    icon('close') +
    '</button><h3>Effect Guide</h3><p>Select an active badge in Player to replay its first moment.</p>' +
    states
      .map(
        (f) =>
          '<section style="--ink:' +
          f.color +
          '">' +
          glyph(f) +
          '<div><b>' +
          f.name +
          '</b><br>' +
          f.guide +
          '</div></section>'
      )
      .join('');
  root.append(guide);
  guide.querySelector('button').onclick = () => guide.close();
  bar.querySelector('.pf-help').onclick = () => guide.showModal();
  bar.querySelector('.pf-toggle').onclick = (e) => {
    ui.fx = !ui.fx;
    if (ui.live)
      try {
        localStorage.setItem('courtside.live.fx', ui.fx ? 'on' : 'off');
      } catch {}
    e.currentTarget.setAttribute('aria-pressed', ui.fx);
    root.classList.toggle('pf-off', !ui.fx);
    refresh();
  };
  const signals = bar.lastElementChild;
  signals.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) select(b.dataset.id);
  };
  let last = '';
  return (s) => {
    ui.effects = new Map(s.e.line.map((id) => [id, playerState(s, id)]));
    const items = [];
    for (const f of states) {
      for (const [id, state] of ui.effects) {
        if (state.active.includes(f)) items.push([id, state, f, true]);
      }
    }
    // Muted category leaders give the bar a use before any thresholds are met.
    if (!items.length)
      for (const [key, metric] of [
        ['fire', 'pts'],
        ['drops', 'min'],
        ['bolt', 'ast'],
        ['glass', 'reb'],
      ]) {
        const pair = [...ui.effects]
          .filter(
            ([id, st]) =>
              !g.people.get(id).unknown && (metric === 'min' ? st.min >= 60 : st.a[metric] > 0)
          )
          .sort(([, a], [, b]) =>
            metric === 'min' ? b.min - a.min : b.a[metric] - a.a[metric]
          )[0];
        if (!pair) continue;
        const [id, state] = pair;
        state.values[key] =
          metric === 'min'
            ? state.min == null
              ? '—'
              : state.values[key]
            : state.a[metric] + ' ' + metric.toUpperCase();
        items.push([id, state, states.find((f) => f.key === key), false]);
      }
    const next = !items.length
      ? '<span class="pf-empty">Select a player on the court to follow their stats.</span>'
      : items
          .map(([id, state, f, lit]) => {
            const p = g.people.get(id);
            return (
              '<button class="pf-signal ' +
              (lit ? 'lit' : '') +
              '" aria-pressed="' +
              (ui.focus === id) +
              '" data-id="' +
              esc(id) +
              '" title="' +
              esc(p.full_name) +
              ' · ' +
              (lit ? 'Active' : 'Inactive') +
              ' · ' +
              f.guide +
              '" style="--ink:' +
              f.color +
              '">' +
              glyph(f) +
              '<span>' +
              f.name +
              '<small>#' +
              esc(p.jersey_number ?? '–') +
              ' · ' +
              state.values[f.key] +
              '</small></span></button>'
            );
          })
          .join('');
    if (next !== last) {
      const active = signals.contains(document.activeElement)
        ? document.activeElement.dataset.id
        : null;
      signals.innerHTML = next;
      if (active)
        [...signals.children].find((b) => b.dataset.id === active)?.focus({ preventScroll: true });
      last = next;
    }
  };
}

export function badges(host, state, stamp) {
  const key = state.active.map((f) => f.key).join();
  if (host.dataset.key !== key) {
    host.dataset.key = key;
    host.innerHTML = state.active
      .map(
        (f) =>
          '<button title="Replay activation" style="--ink:' +
          f.color +
          '">' +
          glyph(f) +
          f.name +
          '<small></small>' +
          icon('play') +
          '</button>'
      )
      .join('');
  }
  state.active.forEach(({ key }, i) => {
    const b = host.children[i];
    b.dataset.replay = state.times[key];
    b.querySelector('small').textContent =
      key === 'drops' ? stamp(state.min) + ' played' : state.values[key];
  });
}

function paintEffects(host, state, enabled, id) {
  const [main, alt] = enabled ? state.active : [];
  const level = state.a.pts >= 45 ? 3 : state.a.pts >= 35 ? 2 : 1;
  const sign = [
    id,
    main?.key,
    alt?.key,
    main?.key === 'fire' ? level : 0,
    state.min >= 2520,
  ].join();
  if (host.dataset.sign === sign) return;
  host.dataset.sign = sign;
  for (const old of [...host.children])
    if (!old.classList.contains('pf-out')) {
      if (!enabled || !host.getClientRects().length) {
        old.remove();
        continue;
      }
      old.classList.add('pf-out');
      old.onanimationcancel = old.onanimationend = (e) => {
        if (e.target === old && e.animationName === 'pf-out') old.remove();
      };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) old.remove();
    }
  if (!main) return;
  const { key, color } = main;
  const scale = key === 'fire' ? 1 + (level - 1) * 0.14 : 1;
  const secondary = alt
    ? '<svg class="pf-secondary" x="' +
      (alt.key === 'drops' || key === 'fire' || key === 'crown' ? 20 : -43) +
      '" y="-33" width="26" height="26" viewBox="' +
      boxes[alt.key] +
      '" style="color:' +
      alt.color +
      '">' +
      art[alt.key] +
      '</svg>'
    : '';
  host.insertAdjacentHTML(
    'beforeend',
    '<g class="pf-in pf-' +
      key +
      '" style="color:' +
      color +
      ';--tempo:' +
      (state.min >= 2520 ? '.72s' : '1.36s') +
      '"><circle class="pf-halo" r="24" fill="none" stroke="currentColor" stroke-width="5"/><g transform="scale(' +
      scale +
      ')">' +
      art[key] +
      '</g>' +
      secondary +
      '</g>'
  );
}

// The SVG shares the canvas projection. The jersey and ball are drawn after FX.
export function markers(canvas, g, ui, select) {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  layer.classList.add('pf-layer');
  layer.setAttribute('viewBox', '0 0 1200 600');
  layer.innerHTML =
    '<g class="pf-art"></g>'.repeat(10) +
    Array.from(
      { length: 10 },
      (_, i) =>
        '<g class="pf-marker" tabindex="0" role="button"><circle class="pf-ring" r="29" fill="none"/><circle r="23" fill="#101523"/><circle r="21" fill="' +
        (i < 5 ? '#111928' : 'white') +
        '"/><circle r="18.5" fill="' +
        g.clubs[i < 5 ? 0 : 1].marker +
        '"/><text text-anchor="middle" y="8.5" fill="' +
        g.clubs[i < 5 ? 0 : 1].number +
        '"></text></g>'
    ).join('') +
    '<g><circle r="12" fill="#ff932a" stroke="#321706" stroke-width="2"/><path stroke="#482010" stroke-width="1.8" fill="none" d="M-12 0H12M0 -12V12M-8 -8Q-2 0 -8 8M8 -8Q2 0 8 8"/><path stroke="#fff9" stroke-width="1.6" fill="none" d="M-7 -6Q-5 -9 -1 -9"/></g>';
  canvas.after(layer);
  const artNodes = [...layer.querySelectorAll('.pf-art')],
    nodes = [...layer.querySelectorAll('.pf-marker')],
    ball = layer.lastElementChild;
  let lastIndex;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  layer.onkeydown = (e) => {
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      select(e.target.dataset.id);
    }
  };
  function sync(s) {
    const { e } = s;
    const changed = e.i !== lastIndex;
    lastIndex = e.i;
    nodes.forEach((node, i) => {
      const id = e.line[i],
        p = g.people.get(id),
        state = ui.effects.get(id);
      if (
        node.dataset.id !== id ||
        node.lastElementChild.textContent !== String(p.jersey_number ?? '–')
      ) {
        artNodes[i].replaceChildren();
        node.dataset.id = id;
        node.setAttribute('aria-label', p.full_name + ' #' + (p.jersey_number ?? '–'));
        node.lastElementChild.textContent = p.jersey_number ?? '–';
      }
      node.setAttribute('aria-pressed', ui.focus === id);
      paintEffects(artNodes[i], state, ui.fx, id);
      if (changed && ui.fx && !reduced.matches) {
        const hit = e.statistics.some(
          (a) => a.player?.id === id && ['assist', 'rebound', 'steal', 'block'].includes(a.type)
        );
        if (hit && state.active.length)
          artNodes[i].firstElementChild?.animate(
            [{ transform: 'scale(1)' }, { transform: 'scale(1.24)' }, { transform: 'scale(1)' }],
            { duration: 380 }
          );
      }
    });
  }
  return {
    sync,
    mode(mode, full) {
      layer.style.display = mode === 2 ? 'none' : '';
      layer.setAttribute('preserveAspectRatio', full ? 'xMidYMid meet' : 'none');
    },
    draw(i, x, y, r, hover, handler, dim, space) {
      const n = nodes[i];
      const transform =
        'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ') scale(' + (r / 21).toFixed(4) + ')';
      n.setAttribute('transform', transform);
      if (artNodes[i].childElementCount) {
        artNodes[i].setAttribute('transform', transform);
        artNodes[i].classList.toggle('tight', !space);
      }
      const cls =
        'pf-marker' +
        (hover ? ' over' : '') +
        (handler ? ' owner' : '') +
        (dim ? ' dim' : '') +
        (!space ? ' tight' : '');
      if (n.getAttribute('class') !== cls) n.setAttribute('class', cls);
    },
    ball(x, y, t, zoom) {
      ball.setAttribute(
        'transform',
        'translate(' + x + ' ' + y + ') rotate(' + t * 280 + ') scale(' + zoom + ')'
      );
    },
  };
}
