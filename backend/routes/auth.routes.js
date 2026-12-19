import { signupSMS } from '../services/signup-sms.js';
import { signupDatabase } from '../services/local-signup.js';
import { recoverAccount } from '../services/recovery.service.js';
import { json, readJsonBody } from '../utils/http.js';
import { tooManyAttempts } from '../middleware/rate-limit.js';
import { AUTH_ACTIONS, credentialError, signupPhone, loginIdentity } from '../validators/auth.js';
import {
  createUser,
  findByEmail,
  findByIdentity,
  passwordMatches,
} from '../services/users.service.js';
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
  if (b.action === 'requestCode' || b.action === 'verifyCode') {
    const result = await recoverAccount(b, process.env, findByEmail);
    if (result.userId) await startSession(req, res, result.userId);
    json(
      res,
      result.error ? { error: result.error } : { ok: true, message: result.message },
      result.status
    );
    return true;
  }
  const registering = ['signup', 'startSignupVerification'].includes(b.action);
  if (registering) b.phone = signupPhone(b);
  const error = credentialError(b);
  if (error) {
    json(res, { error }, 400);
    return true;
  }
  let user;
  if (registering) {
    const result = await signupSMS(
      b,
      process.env.VERIFY_MN_API_KEY,
      signupDatabase(),
      findByIdentity
    );
    if (result) {
      json(res, result.error ? { error: result.error } : result.session, result.status);
      return true;
    }
    const email = b.email.trim().toLowerCase();
    try {
      user = await createUser(email, b.password, b.username, b.phone);
    } catch (e) {
      if (e.code !== 11000) throw e;
      json(res, { error: 'That email, username or phone number is already registered.' }, 409);
      return true;
    }
  } else {
    user = await findByIdentity(loginIdentity(b.identifier ?? b.email));
    if (!user || !passwordMatches(user, b.password)) {
      json(res, { error: 'Sign-in details are incorrect.' }, 401);
      return true;
    }
  }
  await startSession(req, res, user.id);
  json(res, { ok: true });
  return true;
}
