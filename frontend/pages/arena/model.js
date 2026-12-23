export const positions = ['PG', 'SG', 'SF', 'PF', 'C'];
export const formats = ['Live Draft', 'Salary Cap', 'My Team', 'Random Battle'];
export const offenses = [
  'Balanced',
  'Three-point focus',
  'Attack the paint',
  'Pick and roll',
  'Isolation',
  'Fast break',
  'Slow tempo',
  'Motion offense',
  'Post-up offense',
  'Feed the hot hand',
];
export const defenses = [
  'Man-to-man',
  '2-3 zone',
  '3-2 zone',
  'Double team',
  'Full-court press',
  'Switch everything',
  'Protect the paint',
  'Perimeter defense',
  'Drop coverage',
  'Aggressive trapping',
];
export const ranks = [
  'Rookie',
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Diamond',
  'Elite',
  'Legend',
];
export const tier = (r) => Math.min(7, Math.max(0, Math.floor((r - 900) / 150)));
export const clamp = (v, min = 0, max = 100) => Math.min(max, Math.max(min, v));
export const sum = (xs, key) => xs.reduce((n, x) => n + (x?.[key] || 0), 0);
export const defaults = {
  format: formats[0],
  minutes: 6,
  speed: 4,
  cap: 150,
  timer: 20,
  bench: 3,
  watch: 'Friends',
  overtime: 2,
};
export const settings = {
  format: formats,
  minutes: [1, 3, 6, 12],
  speed: [1, 2, 4, 8],
  cap: [100, 125, 150, 175, 200],
  timer: [10, 20, 30, 45],
  bench: [0, 1, 2, 3],
  watch: ['Private', 'Friends', 'Everyone'],
  overtime: [1, 2, 5],
};
export const eligible = (p, i) => i >= 5 || p.roles.includes(positions[i]);
export function analyze(roster) {
  const all = roster.filter(Boolean),
    starters = roster.slice(0, 5).filter(Boolean);
  const avg = (k) => Math.round(sum(starters, k) / Math.max(1, starters.length));
  const keys = ['overall', 'offense', 'defense', 'shooting', 'rebounding', 'passing', 'speed'];
  const values = Object.fromEntries(keys.map((k) => [k, avg(k)]));
  const factors = [];
  let score = 55;
  function adjust(reason, n) {
    if (n) {
      score += n;
      factors.push([reason, n]);
    }
  }
  adjust(
    'Position fit',
    roster.slice(0, 5).reduce((s, p, i) => s + (p ? (eligible(p, i) ? 2 : -10) : 0), 0)
  );
  adjust(
    'Shared club',
    3 *
      (starters.length -
        new Set(starters.map((p) => (['TOT', 'NBA'].includes(p.team) ? p.id : p.team))).size)
  );
  adjust('Competing scorers', -7 * Math.max(0, starters.filter((p) => p.points >= 21).length - 2));
  adjust('Handling depth', starters.some((p) => p.handle >= 75) ? 5 : -5);
  adjust('Floor spacing', starters.filter((p) => p.three >= 72).length >= 2 ? 6 : -4);
  adjust('Passing and shooting', values.passing >= 65 && values.shooting >= 65 ? 5 : -3);
  adjust('Interior presence', starters.some((p) => p.inside >= 74 && p.paint >= 70) ? 5 : -4);
  adjust('Defense and glass', values.defense > 60 && values.rebounding > 55 ? 6 : -4);
  const order = keys.slice(1).sort((a, b) => values[b] - values[a]);
  return {
    ...values,
    chemistry: starters.length ? clamp(score) : 0,
    factors,
    strength: order[0],
    weakness: order.at(-1),
    salary: sum(all, 'salary'),
  };
}
