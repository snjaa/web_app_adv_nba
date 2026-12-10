import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { AUTH_ACTIONS, validCredentials } from '../backend/validators/auth.js';
import { defaultPreferences, validPreferences } from '../backend/validators/preferences.js';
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
    SELECT u.id, u.email, u.display_name, u.favorite_team, u.pro_interest, u.preferences
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).bind(tokenHash(token), Date.now()).first();
}

async function jsonObject(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  let bytes = 0;
  let text = '';
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 16_384) {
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
  if (!validCredentials(body)) return privateJSON({ error: 'Enter a valid email and a password of 10–128 characters.' }, 400);

  const email = body.email.trim().toLowerCase();
  const token = randomBytes(32).toString('hex');
  const db = env.DB;

  if (body.action === 'signup') {
    const id = randomBytes(16).toString('hex');
    const salt = randomBytes(16).toString('hex');
    const hash = (await hashPassword(body.password, salt, 64)).toString('hex');
    const create = db.prepare(`
      INSERT INTO users (id, email, salt, password_hash, display_name)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING
    `).bind(id, email, salt, hash, email.split('@')[0]);
    const statements = [create, sessionInsert(db, token, id)];
    if (previous) {
      statements.push(db.prepare(`
        DELETE FROM sessions WHERE token_hash = ?
        AND EXISTS (SELECT 1 FROM users WHERE id = ?)
      `).bind(tokenHash(previous), id));
    }
    const [created] = await db.batch(statements);
    if (!created.meta.changes) return privateJSON({ error: 'An account already exists. Please log in.' }, 409);
  } else {
    const user = await db.prepare('SELECT id, salt, password_hash FROM users WHERE email = ?').bind(email).first();
    const hash = await hashPassword(body.password, user?.salt ?? '00000000000000000000000000000000', 64);
    const expected = Buffer.from(user?.password_hash ?? '0'.repeat(128), 'hex');
    if (!timingSafeEqual(hash, expected) || !user) return privateJSON({ error: 'Email or password is incorrect.' }, 401);
    const statements = [sessionInsert(db, token, user.id)];
    if (previous) statements.push(deleteSession(db, previous));
    await db.batch(statements);
  }

  return privateJSON({ ok: true }, 200, { 'Set-Cookie': sessionCookie(url, token, sessionLifetime) });
}

export async function accountAPI(request, url, env) {
  const isAccount = url.pathname === '/api/account';
  const isAuth = url.pathname === '/api/auth';
  if (!['GET', 'POST'].includes(request.method) || (isAuth && request.method !== 'POST')) {
    return privateJSON({ error: 'Method not allowed' }, 405);
  }

  let body;
  if (request.method === 'POST') {
    if (request.headers.get('Origin') !== url.origin ||
      request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return privateJSON({ error: 'Invalid request origin or content type' }, 403);
    }
    body = await jsonObject(request);
    if (!body) return privateJSON({ error: 'Invalid request body' }, 400);
  }
  if (isAuth) return auth(request, url, env, body);

  const user = await currentUser(request, env.DB);
  if (isAccount && request.method === 'GET') {
    const profile = user && {
      displayName: user.display_name,
      favoriteTeam: user.favorite_team,
      proInterest: Boolean(user.pro_interest),
    };
    return privateJSON({
      user: user && { displayName: user.display_name, email: user.email },
      profile, plan: 'free', signIn: '/#login', signOut: '/#account',
    });
  }

  if (!user) return privateJSON({ error: 'Please sign in.' }, 401);
  if (isAccount) {
    if (!validProfile(body)) return privateJSON({ error: 'Invalid profile' }, 400);
    const values = [body.displayName.trim(), body.favoriteTeam, Number(body.proInterest)];
    await env.DB.prepare(`
      UPDATE users SET display_name = ?1, favorite_team = ?2, pro_interest = ?3
      WHERE id = ?4 AND (display_name, favorite_team, pro_interest) IS NOT (?1, ?2, ?3)
    `).bind(...values, user.id).run();
  } else if (request.method === 'GET') {
    return privateJSON(user.preferences ? JSON.parse(user.preferences) : defaultPreferences());
  } else {
    if (!validPreferences(body)) return privateJSON({ error: 'Invalid preferences' }, 400);
    const { players, teams, theme, themeTeam } = body;
    const preferences = JSON.stringify({ players, teams, theme, themeTeam });
    await env.DB.prepare(
      'UPDATE users SET preferences = ?1 WHERE id = ?2 AND preferences IS NOT ?1'
    ).bind(preferences, user.id).run();
  }
  return privateJSON({ ok: true });
}
