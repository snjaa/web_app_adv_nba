import { json, readJsonBody } from '../utils/http.js';
import { defaultPreferences, validPreferences } from '../validators/preferences.js';
import { savePreferences } from '../services/users.service.js';

// GET/POST /api/preferences  -> followed players/teams and theme (signed-in only)
export async function preferencesRoutes({ url, req, res, user }) {
  if (url.pathname !== '/api/preferences') return false;
  if (!user) {
    json(res, { error: 'Please sign in.' }, 401);
    return true;
  }
  if (req.method === 'GET') {
    json(res, user.preferences || defaultPreferences());
    return true;
  }
  if (req.method === 'POST') {
    const p = await readJsonBody(req);
    if (!validPreferences(p)) {
      json(res, { error: 'Invalid preferences' }, 400);
      return true;
    }
    await savePreferences(user, p);
    json(res, { ok: true });
    return true;
  }
  return false;
}
