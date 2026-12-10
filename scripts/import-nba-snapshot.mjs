import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  throw new Error('Usage: node scripts/import-nba-snapshot.mjs SNAPSHOT_JSON OUTPUT_SQL');
}

const snapshot = JSON.parse(await readFile(input, 'utf8'));
const { standings, leaders, stats, profile, roster, pbp } = snapshot;
const { year, type } = standings.season;
const seasonPath = `seasons/${year}/${type}`;
const feeds = new Map([
  ['league/teams.json', snapshot.teams],
  ['league/seasons.json', snapshot.seasons],
  ['league/hierarchy.json', snapshot.hierarchy],
  ['league/injuries.json', snapshot.injuries],
  [`${seasonPath}/standings.json`, standings],
  [`${seasonPath}/leaders.json`, leaders],
  [`players/${profile.id}/profile.json`, profile],
  [`teams/${roster.id}/profile.json`, roster],
  [`games/${pbp.id}/pbp.json`, pbp],
]);

const game = Object.fromEntries(['id', 'scheduled', 'status', 'home', 'away'].map(key => [key, pbp[key]]));
game.home_points = pbp.home.points;
game.away_points = pbp.away.points;
const gameDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(game.scheduled));
feeds.set(`games/${gameDate.replaceAll('-', '/')}/schedule.json`, { games: [game], partial_archive: true });
feeds.set(`${seasonPath}/schedule.json`, { games: [game], partial_archive: true });

// Populate the player comparison pool from provider-supplied rankings.
// A player's combined totals cannot be assigned to a single team after a trade.
const rankedPlayers = new Map();
for (const { ranks } of leaders.categories) {
  for (const rank of ranks) {
    if (!rank.player?.id || rank.teams?.length !== 1 || !rank.total || !rank.average) continue;
    rankedPlayers.set(rank.player.id, {
      player: { ...rank.player, total: rank.total, average: rank.average }, team: rank.teams[0],
    });
  }
}

const teams = snapshot.hierarchy.conferences.flatMap(c => c.divisions.flatMap(d => d.teams));
const records = standings.conferences.flatMap(c => c.divisions.flatMap(d => d.teams));
const byTeam = new Map(teams.map(team => [team.id, []]));
for (const { player, team } of rankedPlayers.values()) byTeam.get(team.id)?.push(player);
for (const team of teams) {
  const record = records.find(item => item.id === team.id);
  const data = team.id === stats.id ? stats : {
    ...team, season: standings.season, partial_archive: true,
    own_record: { average: { points: record?.points_for } },
    opponents: { average: { points: record?.points_against } },
    players: byTeam.get(team.id),
  };
  feeds.set(`${seasonPath}/teams/${team.id}/statistics.json`, data);
}

const statements = ['-- NBA project snapshot. Compressed chunks stay below the D1 SQL statement limit.'];
const chunkSize = 16_384;
let chunks = 0;
for (const [path, data] of feeds) {
  const packed = gzipSync(JSON.stringify(data), { level: 9 });
  const escaped = path.replaceAll("'", "''");
  for (let offset = 0; offset < packed.length; offset += chunkSize) {
    const chunk = packed.subarray(offset, offset + chunkSize).toString('hex');
    statements.push(`INSERT INTO nba_archive VALUES ('${escaped}', ${offset / chunkSize}, X'${chunk}') ON CONFLICT DO NOTHING;`);
    chunks++;
  }
}
await writeFile(output, statements.join('\n') + '\n', { flag: 'wx' });
console.log(`Archived ${teams.length} NBA teams, ${rankedPlayers.size} ranked players, ${feeds.size} feeds in ${chunks} chunks.`);
