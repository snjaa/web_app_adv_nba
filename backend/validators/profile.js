import { validUsername } from '../../frontend/js/core/signup-rules.js';
import { TEAM_ALIASES } from './preferences.js';

export function validProfile(p) {
  return (
    (p.username === undefined || validUsername(p.username)) &&
    ['', ...TEAM_ALIASES].includes(p.favoriteTeam) &&
    typeof p.proInterest === 'boolean'
  );
}
