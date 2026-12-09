import { rating } from './statistics.js';

// Compare unlike box-score totals against the scale of a strong single game.
const highlights = [
  { key: 'points', label: 'PTS', name: 'Points', motion: 'shot', benchmark: 25 },
  { key: 'rebounds', label: 'REB', name: 'Rebounds', motion: 'rebound', benchmark: 10 },
  { key: 'assists', label: 'AST', name: 'Assists', motion: 'pass', benchmark: 8 },
  { key: 'steals', label: 'STL', name: 'Steals', motion: 'steal', benchmark: 3 },
  { key: 'blocks', label: 'BLK', name: 'Blocks', motion: 'block', benchmark: 3 },
  { key: 'three_points_made', label: '3PM', name: '3-pointers', motion: 'shot', benchmark: 5 },
];

export function latestCompletedGames(games) {
  const unique = new Map();
  for (const game of games) {
    if (
      game.id &&
      Number.isFinite(Date.parse(game.scheduled)) &&
      ['closed', 'complete'].includes(game.status)
    )
      unique.set(game.id, game);
  }
  return [...unique.values()]
    .sort((a, b) => Date.parse(b.scheduled) - Date.parse(a.scheduled) || a.id.localeCompare(b.id))
    .slice(0, 3);
}

export function topPerformance(summary) {
  const players = [summary?.home, summary?.away].flatMap((team) =>
    (team?.players || [])
      .filter(
        (player) =>
          player.id && player.played !== false && Number.isFinite(player.statistics?.points)
      )
      .map((player) => ({ player, team, stats: player.statistics }))
  );
  if (!players.length) return null;

  const useEfficiency = players.every(({ stats }) => Number.isFinite(stats.efficiency_game_score));
  const score = ({ stats }) =>
    useEfficiency ? stats.efficiency_game_score : rating({ average: stats });
  const best = players.reduce((leader, entry) => (score(entry) > score(leader) ? entry : leader));

  const stats = highlights
    .filter(({ key }) => Number.isFinite(best.stats[key]))
    .map((metric) => ({ ...metric, value: best.stats[metric.key] }));
  const featured = stats.reduce((leader, entry) =>
    entry.value / entry.benchmark > leader.value / leader.benchmark ? entry : leader
  );
  return {
    player: best.player,
    team: best.team,
    featured,
    supporting: stats.filter(
      (stat) => stat !== featured && ['points', 'rebounds', 'assists'].includes(stat.key)
    ),
  };
}
