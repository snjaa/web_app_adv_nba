import { contrast, mix, readable, rgb } from '../../js/core/theme.js';
import { rating } from './statistics.js';

export const roles = ['PG', 'SG', 'SF', 'PF', 'C'];
export const categories = {
  Overview: ['points', 'rebounds', 'assists', 'steals', 'blocks', 'turnovers'],
  Offense: [
    'points',
    'assists',
    'three_points_made',
    'two_points_made',
    'free_throws_made',
    'turnovers',
  ],
  Defense: ['rebounds', 'steals', 'blocks', 'personal_fouls'],
};
const labels = {
  points: 'Points',
  rebounds: 'Rebounds',
  assists: 'Assists',
  steals: 'Steals',
  blocks: 'Blocks',
  turnovers: 'Turnovers',
  personal_fouls: 'Personal fouls',
  three_points_made: 'Three-pointers made',
  two_points_made: 'Two-pointers made',
  free_throws_made: 'Free throws made',
};

export const searchKey = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ø/g, 'o')
    .replace(/đ/g, 'd')
    .replace(/ł/g, 'l')
    .replace(/[^\p{L}\p{N}]/gu, '');

export function eligiblePlayers(pool) {
  return [...pool.values()].filter((p) => p.id && p.total?.games_played > 0);
}

// combine() sums available totals across teams. A missing stint must not count as zero.
export function lineupAverages(player) {
  const average = { ...player.average };
  for (const { total } of player.records.values()) {
    if (!total?.games_played) continue;
    for (const key of Object.keys(labels)) {
      if (!Number.isFinite(total[key])) average[key] = null;
    }
  }
  return average;
}

// Fill the exact roles on both sides before using broader or out-of-position matches.
export function buildLineups(players, shuffle = false) {
  const sides = [Array(5).fill(null), Array(5).fill(null)];
  const score = (p) =>
    (rating(p) ?? p.average?.points ?? 0) * Math.min(1, p.total.games_played / 5);
  const available = new Map(players.map((p) => [p.id, p]));
  const ranked = [...available.values()].sort((a, b) => score(b) - score(a));
  if (shuffle) {
    for (let i = ranked.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ranked[i], ranked[j]] = [ranked[j], ranked[i]];
    }
  }
  const matches = [
    (p, role) => p.primary_position === role,
    (p, role) => p.position?.includes(role.at(-1)),
    () => true,
  ];
  for (const match of matches) {
    roles.forEach((role, i) => {
      for (const side of [i % 2, 1 - (i % 2)]) {
        if (sides[side][i]) continue;
        const player = ranked.find((p) => available.has(p.id) && match(p, role));
        if (!player) continue;
        available.delete(player.id);
        sides[side][i] = player.id;
      }
    });
  }
  return sides;
}

export function lineupRows(lineups, pool, category) {
  const ids = lineups.flat();
  if (
    lineups.some((side) => side.length !== 5) ||
    new Set(ids).size !== 10 ||
    ids.some((id) => !pool.has(id))
  )
    return [];
  return categories[category].map((key) => {
    const values = lineups.map((side) => {
      const stats = side.map((id) => pool.get(id).average?.[key]);
      return stats.every(Number.isFinite) ? stats.reduce((a, b) => a + b, 0) : null;
    });
    const [a, b] = values;
    const missing = values.includes(null);
    const lower = key === 'turnovers' || key === 'personal_fouls';
    const diff = missing ? null : Math.abs(a - b);
    const winner = diff === null || diff < 1e-9 ? null : Number(lower ? b < a : b > a);
    const max = Math.max(a, b);
    const widths = values.map((v) => (missing || !max ? 0 : (v / max) * 100));
    return { key, label: labels[key], values, widths, diff, winner, lower };
  });
}

// Near-neutral swatches do not have a reliable hue.
function hue(hex) {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b),
    span = max - Math.min(r, g, b);
  if (span < 20) return null;
  const sector = max === r ? (g - b) / span : max === g ? 2 + (b - r) / span : 4 + (r - g) / span;
  return (sector * 60 + 360) % 360;
}

export function resolveOpponent(primary, secondary) {
  const a = hue(primary),
    b = hue(secondary);
  if (a === null) return b === null && contrast(secondary, '#000000') > 16 ? secondary : '#f3f5f7';
  const delta = b === null ? 0 : Math.abs(a - b);
  if (
    Math.min(delta, 360 - delta) >= 45 &&
    contrast(primary, secondary) >= 3.25 &&
    contrast(secondary, '#000000') >= 4.5
  )
    return secondary;
  const away =
    a >= 325 || a < 65 ? '#7fddff' : a < 176 ? '#ffc455' : a < 235 ? '#ffab59' : '#6de3d1';
  // A mid-tone primary may contrast with black too, but the away kit must stay light.
  for (let amount = 0; amount <= 100; amount += 2) {
    const candidate = mix(away, '#ffffff', amount / 100);
    if (contrast(candidate, primary) >= 3.5) return candidate;
  }
  return '#ffffff';
}

export function matchupPalette(primary, secondary, surface) {
  const away = resolveOpponent(primary, secondary);
  const dark = mix(primary, '#080e18', 0.75);
  const ink = readable(mix(away, '#040914', 0.86), away, 6);
  return {
    home: primary,
    away,
    dark,
    ink,
    'home-print': readable(primary, '#ffffff', 4.55),
    'home-trim': readable(secondary, primary, 3),
    'home-value': readable(primary, surface, 5.5),
    'away-value': readable(away, surface, 5.5),
    'home-bar': readable(primary, surface, 3),
    'away-bar': readable(away, surface, 3),
  };
}
