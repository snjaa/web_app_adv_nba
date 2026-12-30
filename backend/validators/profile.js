import { validUsername } from '../../frontend/js/core/signup-rules.js';
import { TEAM_ALIASES } from './preferences.js';

export function validProfile(p) {
  return (
    !!p &&
    (p.displayName === undefined ||
      (typeof p.displayName === 'string' &&
        /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'-]{0,59}$/u.test(p.displayName) &&
        p.displayName === p.displayName.trim())) &&
    (p.username === undefined || validUsername(p.username)) &&
    ['', ...TEAM_ALIASES].includes(p.favoriteTeam) &&
    typeof p.proInterest === 'boolean'
  );
}
