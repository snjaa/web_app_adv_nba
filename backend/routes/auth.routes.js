import { json, readJsonBody } from '../utils/http.js';
import { tooManyAttempts } from '../middleware/rate-limit.js';
import { AUTH_ACTIONS, validCredentials } from '../validators/auth.js';
import { createUser, findByEmail, passwordMatches } from '../services/users.service.js';
import { startSession, endSession } from '../services/session.service.js';

// POST /api/auth  { action: 'login' | 'signup' | 'logout', email, password }
export async function authRoutes({ url, req, res }) {
  if (url.pathname !== '/api/auth' || req.method !== 'POST') return false;
  if (tooManyAttempts(req.socket.remoteAddress)) {
    json(res, { error: 'Too many attempts. Try again in one minute.' }, 429);
    return true;
  }
  const b = await readJsonBody(req);
  if (!AUTH_ACTIONS.includes(b.action)) {
    json(res, { error: 'Invalid action' }, 400);
    return true;
  }
  if (b.action === 'logout') {
    await endSession(req, res);
    json(res, { ok: true });
    return true;
  }
  if (!validCredentials(b)) {
    json(res, { error: 'Enter a valid email and a password of 10–128 characters.' }, 400);
    return true;
  }
  const email = b.email.trim().toLowerCase();
  let user = await findByEmail(email);
  if (b.action === 'signup') {
    if (user) {
      json(res, { error: 'An account already exists. Please log in.' }, 409);
      return true;
    }
    try {
      user = await createUser(email, b.password);
    } catch (e) {
      if (e.code !== 11000) throw e;
      json(res, { error: 'An account already exists.' }, 409);
      return true;
    }
  } else if (!user || !passwordMatches(user, b.password)) {
    json(res, { error: 'Email or password is incorrect.' }, 401);
    return true;
  }
  await startSession(req, res, user.id);
  json(res, { ok: true });
  return true;
}
