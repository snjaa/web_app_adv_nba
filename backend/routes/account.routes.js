import { json, readJsonBody } from '../utils/http.js';
import { validProfile } from '../validators/profile.js';
import { saveProfile } from '../services/users.service.js';

// GET /api/account  -> current user + profile (null when signed out)
// POST /api/account -> update profile
export async function accountRoutes({ url, req, res, user }) {
  if (url.pathname !== '/api/account') return false;
  if (req.method === 'GET') {
    json(res, {
      user: user ? { displayName: user.profile.displayName, email: user.email } : null,
      profile: user?.profile || null,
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
    await saveProfile(user, p);
    json(res, { ok: true });
    return true;
  }
  return false;
}
