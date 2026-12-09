import { TEAM_ALIASES } from './preferences.js';

export function validProfile(p) {
  return (
    typeof p.displayName === 'string' &&
    p.displayName.trim() &&
    p.displayName.length <= 60 &&
    ['', ...TEAM_ALIASES].includes(p.favoriteTeam) &&
    typeof p.proInterest === 'boolean'
  );
}
