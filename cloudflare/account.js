import { changeAvatar, available, cleanup } from './avatar.js';
import { signupSMS } from '../backend/services/signup-sms.js';
import { usernameKey } from '../frontend/js/core/signup-rules.js';
import { recoverAccount } from '../backend/services/recovery.service.js';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { AUTH_ACTIONS, credentialError, signupPhone, loginIdentity } from '../backend/validators/auth.js';
import { nextPreferences, defaultPreferences, validPreferences } from '../backend/validators/preferences.js';
import { validProfile } from '../backend/validators/profile.js';

const hashPassword = promisify(scrypt);
const sessionLifetime = 86_400;
const tokenHash = token => createHash('sha256').update(token).digest('hex');
const sessionToken = request =>
  /(?:^|;\s*)court_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('Cookie') || '')?.[1];

function sessionCookie(url, token, age) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `court_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secure}`;
}

export function privateJSON(body, status = 200, headers) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

export async function currentUser(request, db) {
  const token = sessionToken(request);
  if (!token) return null;
  return db.prepare(`
    SELECT u.id, u.email, u.username_key, u.phone, u.favorite_team, u.pro_interest, u.preferences
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).bind(tokenHash(token), Date.now()).first();
}

async function jsonObject(request, limit = 16_384) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  let bytes = 0;
  let text = '';
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(text + decoder.decode());
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function sessionInsert(db, token, userId) {
  return db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    SELECT ?, id, ? FROM users WHERE id = ?
  `).bind(tokenHash(token), Date.now() + sessionLifetime * 1000, userId);
}

function deleteSession(db, token) {
  return db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash(token));
}

async function auth(request, url, env, body) {
  if (!AUTH_ACTIONS.includes(body.action)) return privateJSON({ error: 'Invalid action' }, 400);
  const previous = sessionToken(request);
  if (body.action === 'logout') {
    if (previous) await deleteSession(env.DB, previous).run();
    return privateJSON({ ok: true }, 200, { 'Set-Cookie': sessionCookie(url, '', 0) });
  }

  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const { success } = await env.AUTH_LIMIT.limit({ key: ip });
  if (!success) return privateJSON({ error: 'Too many attempts. Try again in one minute.' }, 429, { 'Retry-After': '60' });
  const token = randomBytes(32).toString('hex');
  const db = env.DB;
  if (body.action === 'requestCode' || body.action === 'verifyCode') {
    const result = await recoverAccount(body, env, email =>
      db.prepare('SELECT id, email, phone FROM users WHERE email = ?').bind(email).first());
    if (result.error) return privateJSON({ error: result.error }, result.status);
    if (!result.userId) return privateJSON({ ok: true, message: result.message });
    const statements = [sessionInsert(db, token, result.userId)];
    if (previous) statements.push(deleteSession(db, previous));
    await db.batch(statements);
    return privateJSON({ ok: true }, 200, { 'Set-Cookie': sessionCookie(url, token, sessionLifetime) });
  }
  const registering = ['signup', 'startSignupVerification'].includes(body.action);
  if (registering) body.phone = signupPhone(body);
  const error = credentialError(body);
  if (error) return privateJSON({ error }, 400);
  if (registering) {
    const result = await signupSMS(body, env.VERIFY_MN_API_KEY, db, ({ email, username, phone }) =>
      db.prepare('SELECT id FROM users WHERE email = ? OR username_key = ? OR phone = ?')
        .bind(email, username, phone).first());
    if (result) return privateJSON(result.error ? { error: result.error } : result.session, result.status);
    const email = body.email.trim().toLowerCase();
    const id = randomBytes(16).toString('hex');
    const salt = randomBytes(16).toString('hex');
    const hash = (await hashPassword(body.password, salt, 64)).toString('hex');
    const create = db.prepare(`
      INSERT INTO users (id, email, salt, password_hash, display_name, username_key, phone)
      VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
    `).bind(id, email, salt, hash, body.username, usernameKey(body.username), body.phone);
    const statements = [create, sessionInsert(db, token, id)];
    if (previous) {
      statements.push(db.prepare(`
        DELETE FROM sessions WHERE token_hash = ?
        AND EXISTS (SELECT 1 FROM users WHERE id = ?)
      `).bind(tokenHash(previous), id));
    }
    const [created] = await db.batch(statements);
    if (!created.meta.changes) return privateJSON({ error: 'That email, username or phone number is already registered.' }, 409);
  } else {
    const identity = loginIdentity(body.identifier ?? body.email);
    const user = await db.prepare(`
      SELECT id, salt, password_hash FROM users
      WHERE email = ? OR username_key = ? OR phone = ?
    `).bind(identity.email ?? null, identity.username ?? null, identity.phone ?? null).first();
    const hash = await hashPassword(body.password, user?.salt ?? '00000000000000000000000000000000', 64);
    const expected = Buffer.from(user?.password_hash ?? '0'.repeat(128), 'hex');
    if (!timingSafeEqual(hash, expected) || !user) return privateJSON({ error: 'Sign-in details are incorrect.' }, 401);
    const statements = [sessionInsert(db, token, user.id)];
    if (previous) statements.push(deleteSession(db, previous));
    await db.batch(statements);
  }

  return privateJSON({ ok: true }, 200, { 'Set-Cookie': sessionCookie(url, token, sessionLifetime) });
}

export async function accountAPI(request, url, env) {
  if (url.pathname === '/api/avatar') {
    return changeAvatar(request, url, env, await currentUser(request, env.DB), privateJSON, jsonObject);
  }
  const isAccount = url.pathname === '/api/account';
  const isAuth = url.pathname === '/api/auth';
  const deleting = isAccount && request.method === 'DELETE';
  if ((!deleting && !['GET', 'POST'].includes(request.method)) || (isAuth && request.method !== 'POST')) {
    return privateJSON({ error: 'Method not allowed' }, 405);
  }

  let body;
  if (request.method === 'POST' || deleting) {
    if (request.headers.get('Origin') !== url.origin ||
      request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return privateJSON({ error: 'Invalid request origin or content type' }, 403);
    }
    if (deleting) {
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      const { success } = await env.AUTH_LIMIT.limit({ key: 'delete:' + ip });
      if (!success) return privateJSON({ error: 'Too many attempts. Try again in one minute.' }, 429, { 'Retry-After': '60' });
      const token = sessionToken(request);
      if (!token) return privateJSON({ error: 'Please sign in.' }, 401);
      // Resolve the session inside the delete so expiry, logout and duplicate
      // requests cannot race a separate lookup. sessions.user_id cascades.
      const owner = await currentUser(request, env.DB);
      const result = await env.DB.prepare(`
        DELETE FROM users WHERE id = (
          SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?
        )
      `).bind(tokenHash(token), Date.now()).run();
      if (!result.meta.changes) return privateJSON({ error: 'Please sign in.' }, 401);
      if (owner) await cleanup(env, owner.id).catch(() => console.error('Avatar cleanup queued'));
      return privateJSON({ ok: true }, 200, { 'Set-Cookie': sessionCookie(url, '', 0) });
    }
    body = await jsonObject(request, url.pathname === '/api/preferences' ? 49_152 : undefined);
    if (!body) return privateJSON({ error: 'Invalid request body' }, 400);
  }
  if (isAuth) return auth(request, url, env, body);

  const user = await currentUser(request, env.DB);
  if (isAccount && request.method === 'GET') {
    if (url.searchParams.has('username')) {
      return available(env, user, url.searchParams.get('username'), privateJSON);
    }
    const identity = user && await env.DB.prepare(`
      SELECT u.display_name AS displayName, u.avatar_frame AS frame, p.avatar_path AS avatar
      FROM users u LEFT JOIN arena_profiles p ON p.id=u.id WHERE u.id=?
    `).bind(user.id).first();
    if (identity) identity.frame = !!identity.frame;
    const profile = user && {
      favoriteTeam: user.favorite_team,
      proInterest: Boolean(user.pro_interest),
    };
    return privateJSON({
      user: user && { username: user.username_key, email: user.email, phone: user.phone },
      preferences: user ? (user.preferences ? JSON.parse(user.preferences) : defaultPreferences()) : null,
      identity, profile, plan: 'free', signIn: '/#login', signOut: '/#account',
    });
  }

  if (!user) return privateJSON({ error: 'Please sign in.' }, 401);
  if (isAccount) {
    if (!validProfile(body)) return privateJSON({ error: 'Invalid profile' }, 400);
    if (body.username !== undefined || body.displayName !== undefined) {
      const key = body.username === undefined ? user.username_key : usernameKey(body.username);
      const update = await env.DB.prepare(`
        UPDATE OR IGNORE users SET username_key = ?, display_name = ?, favorite_team = ?, pro_interest = ?
        WHERE id = ?
      `).bind(key, body.displayName ?? body.username, body.favoriteTeam, Number(body.proInterest), user.id).run();
      if (!update.meta.changes) return privateJSON({ error: 'That username is already taken.' }, 409);
      return privateJSON({ ok: true, username: key, displayName: body.displayName ?? body.username });
    }
    const values = [body.favoriteTeam, Number(body.proInterest)];
    await env.DB.prepare(`
      UPDATE users SET favorite_team = ?1, pro_interest = ?2
      WHERE id = ?3 AND (favorite_team, pro_interest) IS NOT (?1, ?2)
    `).bind(...values, user.id).run();
  } else if (request.method === 'GET') {
    return privateJSON(user.preferences ? JSON.parse(user.preferences) : defaultPreferences());
  } else {
    if (!validPreferences(body)) return privateJSON({ error: 'Invalid preferences' }, 400);
    if (body.owner !== undefined && body.owner !== user.email)
      return privateJSON({ error: 'Session changed' }, 401);
    const previous = user.preferences ? JSON.parse(user.preferences) : defaultPreferences();
    const next = nextPreferences(previous, body);
    if (!next) return privateJSON({ error: 'Preferences changed', preferences: previous }, 409);
    const preferences = JSON.stringify(next);
    if (preferences !== user.preferences) {
      const result = await env.DB.prepare(
        'UPDATE users SET preferences = ?1 WHERE id = ?2 AND preferences IS ?3'
      ).bind(preferences, user.id, user.preferences ?? null).run();
      if (!result.meta.changes) {
        const latest = await currentUser(request, env.DB);
        if (!latest || latest.id !== user.id) return privateJSON({ error: 'Session changed' }, 401);
        return privateJSON({ error: 'Preferences changed', preferences: latest.preferences ? JSON.parse(latest.preferences) : defaultPreferences() }, 409);
      }
    }
    return privateJSON({ ok: true, revision: next.revision });
  }
  return privateJSON({ ok: true });
}
