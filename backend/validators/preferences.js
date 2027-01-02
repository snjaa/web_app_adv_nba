export const TEAM_ALIASES =
  'ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS'.split(
    ' '
  );

export const defaultPreferences = () => ({
  players: [],
  teams: [],
  theme: 'light',
  themeTeam: 'LAL',
});

export function validPreferences(p) {
  return (
    p &&
    (p.revision === undefined ||
      (Number.isSafeInteger(p.revision) &&
        p.revision >= 0 &&
        p.revision < Number.MAX_SAFE_INTEGER)) &&
    ['light', 'dark', 'system', 'team'].includes(p.theme) &&
    TEAM_ALIASES.includes(p.themeTeam) &&
    (p.appearance === undefined || ['light', 'dark', 'system'].includes(p.appearance)) &&
    ['players', 'teams'].every(
      (k) =>
        Array.isArray(p[k]) &&
        p[k].length <= 30 &&
        p[k].every(
          (x) =>
            x &&
            typeof x.id === 'string' &&
            Object.keys(x).every((k) =>
              ['id', 'name', 'reference', 'alias', 'pinned', 'priority', 'createdAt'].includes(k)
            ) &&
            (x.pinned === undefined || typeof x.pinned === 'boolean') &&
            (x.priority === undefined || typeof x.priority === 'boolean') &&
            (x.createdAt === undefined ||
              (Number.isSafeInteger(x.createdAt) &&
                x.createdAt > 0 &&
                x.createdAt <= Date.now() + 86400000)) &&
            /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x.id) &&
            typeof x.name === 'string' &&
            x.name.trim().length > 0 &&
            x.name.length <= 120 &&
            typeof x.reference === 'string' &&
            /^\d{0,12}$/.test(x.reference) &&
            typeof x.alias === 'string' &&
            x.alias.length <= 5
        ) &&
        new Set(p[k].map((x) => x.id.toLowerCase())).size === p[k].length
    )
  );
}

// One ordered list per entity type inside the user's existing preferences.
// Versioned clients compare the snapshot they read before replacing it.
export function nextPreferences(current, input) {
  const { players, teams, theme, themeTeam, appearance, revision } = input;
  if (revision !== undefined && revision !== (current?.revision ?? 0)) return null;
  const result = { players, teams, theme, themeTeam, appearance };
  if (revision !== undefined || current?.revision !== undefined)
    result.revision = (current?.revision ?? 0) + 1;
  return result;
}
