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
    ['light', 'dark', 'system', 'team'].includes(p.theme) &&
    TEAM_ALIASES.includes(p.themeTeam) &&
    (p.appearance === undefined || ['light', 'dark', 'system'].includes(p.appearance)) &&
    ['players', 'teams'].every(
      (k) =>
        Array.isArray(p[k]) &&
        p[k].length <= 30 &&
        new Set(p[k].map((x) => x?.id)).size === p[k].length &&
        p[k].every(
          (x) =>
            x &&
            /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x.id) &&
            typeof x.name === 'string' &&
            x.name.length <= 120 &&
            typeof x.reference === 'string' &&
            /^\d{0,12}$/.test(x.reference) &&
            typeof x.alias === 'string' &&
            x.alias.length <= 5
        )
    )
  );
}
