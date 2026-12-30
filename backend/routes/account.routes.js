import { syncArenaUsers } from '../arena/local.js';
import { json, readJsonBody } from '../utils/http.js';
import { defaultPreferences } from '../validators/preferences.js';
import { validProfile } from '../validators/profile.js';
import { tooManyAttempts, tooManyNBARequests } from '../middleware/rate-limit.js';
import { revokeUserSessions } from '../services/session.service.js';
import { discard } from './avatar.routes.js';
import { validUsername, usernameKey } from '../../frontend/js/core/signup-rules.js';
import { deleteUser, saveProfile, findByIdentity } from '../services/users.service.js';

// GET /api/account  -> current user + profile (null when signed out)
// POST /api/account -> update profile
export async function accountRoutes({ url, req, res, user }) {
  if (url.pathname !== '/api/account') return false;
  if (req.method === 'DELETE') {
    if (tooManyAttempts('delete:' + req.socket.remoteAddress)) {
      res.setHeader('Retry-After', '60');
      json(res, { error: 'Too many attempts. Try again in one minute.' }, 429);
    } else if (!user || !(await deleteUser(user))) {
      json(res, { error: 'Please sign in.' }, 401);
    } else {
      syncArenaUsers();
      await discard(user.avatar);
      await revokeUserSessions(user.id, res);
      json(res, { ok: true });
    }
    return true;
  }
  if (req.method === 'GET' && url.searchParams.has('username')) {
    const name = url.searchParams.get('username');
    if (!user) json(res, { error: 'Please sign in.' }, 401);
    else if (!validUsername(name)) json(res, { error: 'Invalid username.' }, 400);
    else if (tooManyNBARequests('check-name:' + user.id))
      json(res, { error: 'Try again in one minute.' }, 429);
    else {
      const hit = await findByIdentity({ username: usernameKey(name) });
      json(res, { available: !hit || hit.id === user.id });
    }
    return true;
  }
  if (req.method === 'GET') {
    json(res, {
      user: user
        ? { username: user.usernameKey ?? null, email: user.email, phone: user.phone ?? null }
        : null,
      identity: user
        ? {
            avatar: user.avatar ?? null,
            frame: user.frame !== false,
            displayName: user.displayName ?? null,
          }
        : null,
      preferences: user ? user.preferences || defaultPreferences() : null,
      profile: user
        ? { favoriteTeam: user.profile.favoriteTeam, proInterest: user.profile.proInterest }
        : null,
      plan: 'free',
      signIn: '/#login',
      signOut: '/#account',
    });
    return true;
  }
  if (req.method === 'POST') {
    if (!user) {
      json(res, { error: 'Please sign in.' }, 401);
      return true;
    }
    const p = await readJsonBody(req);
    if (!validProfile(p)) {
      json(res, { error: 'Invalid profile' }, 400);
      return true;
    }
    if (!(await saveProfile(user, p))) {
      json(res, { error: 'That username is already taken.' }, 409);
      return true;
    }
    syncArenaUsers();
    json(res, { ok: true, username: user.usernameKey ?? null, displayName: user.displayName });
    return true;
  }
  return false;
}
