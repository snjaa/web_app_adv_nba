import { beginLoading } from './LoadingIndicator.js';
import { h, useEffect, useRef } from '../core/runtime.js';

const positions = {
  PG: 'Point guard',
  SG: 'Shooting guard',
  SF: 'Small forward',
  PF: 'Power forward',
  C: 'Center',
};
const metrics = [
  ['points', 'PPG'],
  ['rebounds', 'RPG'],
  ['assists', 'APG'],
];

function preload(url) {
  const image = new Image();
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  image.fetchPriority = 'high';
  let timeout;
  return new Promise((resolve, reject) => {
    timeout = setTimeout(() => reject(Error('Image timed out')), 8000);
    image.onerror = reject;
    image.onload = () => image.decode().then(() => resolve(image), reject);
    image.src = url;
  }).finally(() => {
    clearTimeout(timeout);
    image.onload = image.onerror = null;
  });
}

// Cache decoded images and in-flight requests, but allow transient failures to recover.
export function createPhotoLoader(read = preload) {
  const cache = new Map();
  return async (player, team, active) => {
    const sources = [];
    if (player?.heroImage) sources.push([player.imageKind, player.heroImage]);
    if (player) sources.push(['headshot', player.headshot]);
    sources.push(['logo', team.logo]);
    for (const [kind, url] of sources) {
      if (!active()) return;
      if (!cache.has(url)) {
        if (cache.size >= 8) cache.delete(cache.keys().next().value);
        const request = read(url).catch((error) => {
          if (cache.get(url) === request) cache.delete(url);
          throw error;
        });
        cache.set(url, request);
      }
      try {
        const image = await cache.get(url);
        if (active()) return { image, kind };
        return;
      } catch {
        /* Advance to the next distinct source. */
      }
    }
    return null;
  };
}
const loadPhoto = createPhotoLoader();

function PlayerImage({ player, team }) {
  const frame = useRef();
  useEffect(() => {
    const box = frame.current;
    let active = true;
    const previous = box.lastElementChild;
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const finish = beginLoading(box, 'Loading player photo…', { variant: 'overlay' });
    if (previous) {
      previous.alt = '';
      previous.classList.add('leaving');
    }
    box.dataset.fallback = team.alias;
    loadPhoto(player, team, () => active).then((result) => {
      if (!active) return;
      finish();
      if (!result) {
        box.replaceChildren();
        box.dataset.kind = 'text';
        return;
      }
      const { image, kind } = result;
      image.alt = kind === 'logo' ? team.name : player.name;
      image.className = kind;
      image.style.objectPosition = kind === 'cutout' ? player.imagePosition : 'center bottom';
      box.dataset.kind = kind;
      box.append(image);
      if (!motion || image === previous) {
        box.replaceChildren(image);
        return;
      }
      const delay = Math.max(0, 250 - (performance.now() - start));
      const fade = image.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 400,
        delay,
        fill: 'backwards',
      });
      fade.onfinish = () => {
        if (active) previous?.remove();
      };
    });
    return () => {
      active = false;
      finish();
      // A rapid switch may interrupt the previous crossfade.
      for (const child of [...box.children]) {
        if (child !== box.lastElementChild) child.remove();
        else child.getAnimations().forEach((animation) => animation.cancel());
      }
    };
  }, [team, player]);
  return h('div', { ref: frame, className: 'spotlight-photo' });
}

export function statLine(player, year, average) {
  if (Number(year) < player.debut) return null;
  return metrics.map(([key, label]) => {
    const value = average?.[key];
    return [label, Number.isFinite(value) && value >= 0 ? value.toFixed(1) : '—'];
  });
}

function PlayerStatistics({ player, year, average }) {
  const line = statLine(player, year, average);
  if (!line)
    return h(
      'p',
      { className: 'spotlight-unavailable' },
      'Before NBA debut · No stats for this season'
    );
  return h(
    'dl',
    { className: 'spotlight-stats', 'aria-label': 'Selected season averages' },
    line.map(([label, value]) =>
      h('div', { key: label }, h('dt', null, label), h('dd', null, value))
    )
  );
}

export function PlayerSpotlight({ team, player, year, average }) {
  return h(
    'div',
    { className: 'player-spotlight' },
    h(
      'span',
      { className: 'spotlight-number', key: 'number' + team.alias, 'aria-hidden': true },
      player?.jersey
    ),
    h(PlayerImage, { team, player }),
    player &&
      h(
        'div',
        { className: 'spotlight-info', key: team.alias },
        h(
          'div',
          { className: 'spotlight-bio' },
          h('h2', { style: { '--length': player.name.length } }, player.name),
          h('span', null, '#' + player.jersey + '  /  ' + positions[player.position])
        ),
        h(
          'div',
          { className: 'spotlight-bottom' },
          h(PlayerStatistics, { player, year, average }),
          h(
            'button',
            {
              type: 'button',
              className: 'cover-button spotlight-action',
              onClick: () => window.CourtData.showPlayer(player.id),
            },
            'View Player',
            h('span', { 'aria-hidden': true }, '→')
          )
        )
      )
  );
}
