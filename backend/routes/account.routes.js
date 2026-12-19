import { json, readJsonBody } from '../utils/http.js';
import { defaultPreferences } from '../validators/preferences.js';
import { validProfile } from '../validators/profile.js';
import { saveProfile } from '../services/users.service.js';

// GET /api/account  -> current user + profile (null when signed out)
// POST /api/account -> update profile
export async function accountRoutes({ url, req, res, user }) {
  if (url.pathname !== '/api/account') return false;
  if (req.method === 'GET') {
    json(res, {
      user: user
        ? { username: user.usernameKey ?? null, email: user.email, phone: user.phone ?? null }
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
    json(res, { ok: true, username: user.usernameKey ?? null });
    return true;
  }
  return false;
}
