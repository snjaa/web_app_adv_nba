/* Node built-ins only. Private SQLite storage is never exposed by the static server. */
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const fs = require('node:fs');
const path = require('node:path');
const derive = promisify(scrypt);
const TTL = 7 * 24 * 60 * 60 * 1000;
const cookieName = 'courtside_session';
const error = (status, message) => Object.assign(new Error(message), { status });
function createAuth(root) {
  const directory = process.env.AUTH_DATA_DIR || path.join(root, 'private');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const databasePath = path.join(directory, 'accounts.sqlite');
  const db = new DatabaseSync(databasePath);
  fs.chmodSync(databasePath, 0o600);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL, password_hash TEXT NOT NULL, favorite_team TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS account_photos (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      version TEXT NOT NULL, png BLOB NOT NULL);`);
  function publicUser(u) {
    const photo = db.prepare('SELECT version FROM account_photos WHERE user_id=?').get(u.id);
    return { id: u.id, name: u.name, email: u.email, favoriteTeam: u.favorite_team, createdAt: u.created_at,
      avatarUrl: photo ? '/api/account/avatar?v=' + photo.version : null };
  }
  const teams = new Set(['', ...JSON.parse(fs.readFileSync(path.join(root, 'data/snapshot.json'), 'utf8')).hierarchy.conferences.flatMap(c => c.divisions.flatMap(d => d.teams.map(t => t.alias)))]);
  const limits = new Map();
  let activeHashes = 0;
  const hashToken = t => createHash('sha256').update(t).digest('hex');
  function rate(key, max = 30) {
    const now = Date.now();
    for (const [k, value] of limits) if (value.until < now) limits.delete(k);
    const entry = limits.get(key) || { count: 0, until: now + 15 * 60000 };
    entry.count++; limits.set(key, entry);
    if (entry.count > max) throw error(429, 'Хэт олон оролдлого хийлээ. 15 минутын дараа дахин оролдоно уу.');
  }
  async function hash(password, salt) {
    if (activeHashes >= 4) throw error(503, 'Сервер ачаалалтай байна. Түр хүлээгээд дахин оролдоно уу.');
    activeHashes++;
    try { return (await derive(password, salt, 64, { N: 16384, r: 8, p: 1 })).toString('hex'); }
    finally { activeHashes--; }
  }
  const email = value => {
    if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
      throw error(400, 'Зөв имэйл хаяг оруулна уу.');
    return value.trim().toLowerCase();
  };
  const name = value => {
    if (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > 60)
      throw error(400, 'Нэр 2–60 тэмдэгттэй байна.');
    return value.trim();
  };
  const password = value => {
    if (typeof value !== 'string' || value.length < 10 || value.length > 128)
      throw error(400, 'Нууц үг 10–128 тэмдэгттэй байна.');
    return value;
  };
  async function verify(value, user) {
    if (typeof value !== 'string' || value.length > 128) return false;
    const found = await hash(value, user?.salt || '00000000000000000000000000000000');
    return timingSafeEqual(Buffer.from(found, 'hex'), Buffer.from(user?.password_hash || '0'.repeat(128), 'hex')) && !!user;
  }
  function token(req) {
    const match = (req.headers.cookie || '').match(/(?:^|;\s*)courtside_session=([a-f0-9]{64})(?:;|$)/);
    return match?.[1];
  }
  function current(req) {
    const t = token(req); if (!t) return null;
    return db.prepare(`SELECT users.* FROM users JOIN sessions ON users.id=sessions.user_id
      WHERE sessions.token_hash=? AND sessions.expires_at>?`).get(hashToken(t), Date.now()) || null;
  }
  function cookie(res, value, seconds) {
    const secure = process.env.APP_ORIGIN?.startsWith('https://') ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${cookieName}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${seconds}${secure}`);
  }
  function session(req, res, userId) {
    const old = token(req);
    if (old) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(old));
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now());
    const value = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hashToken(value), userId, Date.now() + TTL);
    cookie(res, value, TTL / 1000);
  }
  function send(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }
  async function readBytes(req, limit) {
    if (Number(req.headers['content-length']) > limit) throw error(413, 'Хүсэлт хэт том байна.');
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > limit) throw error(413, 'Хүсэлт хэт том байна.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, size);
  }
  async function body(req) {
    if (!req.headers['content-type']?.startsWith('application/json')) throw error(415, 'JSON хүсэлт шаардлагатай.');
    const text = (await readBytes(req, 8192)).toString('utf8');
    try { const value = JSON.parse(text); if (!value || Array.isArray(value) || typeof value !== 'object') throw 0; return value; }
    catch { throw error(400, 'Хүсэлтийн бүтэц буруу байна.'); }
  }
  async function handle(req, res, url) {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const route = url.pathname;
      if (req.method === 'GET' && route === '/api/account/avatar') {
        const u = current(req);
        if (!u) throw error(401, 'Эхлээд нэвтэрнэ үү.');
        const photo = db.prepare('SELECT png FROM account_photos WHERE user_id=? AND version=?').get(u.id, url.searchParams.get('v'));
        if (!photo) throw error(404, 'Зураг олдсонгүй.');
        res.writeHead(200, { 'Content-Type': 'image/png' });
        res.end(photo.png);
        return;
      }
      if (req.method === 'GET' && route === '/api/auth/me') {
        const u = current(req); send(res, 200, { user: u ? publicUser(u) : null }); return;
      }
      if (req.method === 'GET' && route === '/api/account') {
        const u = current(req); if (!u) throw error(401, 'Эхлээд нэвтэрнэ үү.');
        send(res, 200, { user: publicUser(u) }); return;
      }
      if (req.method !== 'POST') throw error(405, 'Энэ хүсэлтийг зөвшөөрөхгүй.');
      // Custom header forces a same-origin browser request; no CORS permissions are granted.
      const allowedOrigins = process.env.APP_ORIGIN ? [process.env.APP_ORIGIN]
        : [`http://localhost:${process.env.PORT || 3000}`, `http://127.0.0.1:${process.env.PORT || 3000}`];
      if (req.headers['x-csrf-protection'] !== '1' || (req.headers.origin && !allowedOrigins.includes(req.headers.origin)))
        throw error(403, 'Хүсэлтийн эх сурвалж зөвшөөрөгдөөгүй.');
      const ip = req.socket.remoteAddress;
      rate(ip + ':write', 80);
      if (route === '/api/account/avatar') {
        const u = current(req);
        if (!u) throw error(401, 'Эхлээд нэвтэрнэ үү.');
        if (req.headers['x-account-id'] !== u.id) throw error(409, 'Аккаунт солигдсон байна. Хуудсаа шинэчилнэ үү.');
        if (req.headers['content-type'] !== 'image/png') throw error(415, 'PNG зураг шаардлагатай.');
        const png = await readBytes(req, 512 * 1024);
        // The profile form exports a square PNG regardless of the original image format.
        if (png.length < 57 || !png.subarray(0, 16).equals(Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')) ||
            png.readUInt32BE(16) !== 320 || png.readUInt32BE(20) !== 320 ||
            !png.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'))) {
          throw error(400, 'Профайл зургийн өгөгдөл буруу байна.');
        }
        const owner = current(req);
        if (owner?.id !== u.id) throw error(401, 'Дахин нэвтэрнэ үү.');
        db.prepare(`INSERT INTO account_photos (user_id,version,png) VALUES (?,?,?)
          ON CONFLICT(user_id) DO UPDATE SET version=excluded.version,png=excluded.png`).run(u.id, randomUUID(), png);
        send(res, 200, { user: publicUser(owner) });
        return;
      }
      const b = await body(req);
      if (route === '/api/auth/register') {
        rate(ip + ':register', 10);
        const e = email(b.email), n = name(b.name), p = password(b.password);
        if (db.prepare('SELECT id FROM users WHERE email=?').get(e)) throw error(409, 'Энэ имэйл бүртгэлтэй байна. Нэвтэрнэ үү.');
        const salt = randomBytes(16).toString('hex'), hashed = await hash(p, salt), id = randomUUID();
        try { db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?)').run(id, n, e, salt, hashed, '', new Date().toISOString()); }
        catch (e) { if (e.code?.includes('SQLITE_CONSTRAINT') || e.message.includes('UNIQUE')) throw error(409, 'Энэ имэйл бүртгэлтэй байна.'); throw e; }
        session(req, res, id); send(res, 201, { user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(id)) }); return;
      }
      if (route === '/api/auth/login') {
        rate(ip + ':login', 25);
        const e = email(b.email); rate('login:' + hashToken(e), 15);
        const u = db.prepare('SELECT * FROM users WHERE email=?').get(e);
        if (!await verify(b.password, u)) throw error(401, 'Имэйл эсвэл нууц үг буруу байна.');
        session(req, res, u.id); send(res, 200, { user: publicUser(u) }); return;
      }
      if (route === '/api/auth/logout') {
        const t = token(req); if (t) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(t));
        cookie(res, '', 0); send(res, 200, { ok: true }); return;
      }
      const u = current(req); if (!u) throw error(401, 'Нэвтрэх хугацаа дууссан байна. Дахин нэвтэрнэ үү.');
      if (route === '/api/account/profile') {
        const n = name(b.name), favorite = b.favoriteTeam ?? '';
        if (!teams.has(favorite)) throw error(400, 'Жагсаалтаас багаа сонгоно уу.');
        db.prepare('UPDATE users SET name=?,favorite_team=? WHERE id=?').run(n, favorite, u.id);
      } else if (['/api/account/email', '/api/account/password', '/api/account/delete'].includes(route)) {
        rate(ip + ':sensitive', 15);
        if (!await verify(b.currentPassword, u)) throw error(401, 'Одоогийн нууц үг буруу байна.');
        if (!db.prepare('SELECT id FROM users WHERE id=? AND password_hash=?').get(u.id, u.password_hash)) throw error(401, 'Дахин нэвтэрнэ үү.');
        if (route.endsWith('/delete')) {
          if (b.confirmation !== 'УСТГАХ') throw error(400, 'Баталгаажуулах талбарт УСТГАХ гэж бичнэ үү.');
          db.prepare('DELETE FROM users WHERE id=?').run(u.id); cookie(res, '', 0); send(res, 200, { ok: true }); return;
        }
        if (route.endsWith('/email')) {
          const e = email(b.email);
          if (db.prepare('SELECT id FROM users WHERE email=? AND id<>?').get(e, u.id)) throw error(409, 'Энэ имэйл өөр бүртгэлд ашиглагдаж байна.');
          db.prepare('UPDATE users SET email=? WHERE id=?').run(e, u.id);
        } else {
          const salt = randomBytes(16).toString('hex'), hashed = await hash(password(b.newPassword), salt);
          // Reject a stale simultaneous password change or a deleted account.
          const update = db.prepare('UPDATE users SET salt=?,password_hash=? WHERE id=? AND password_hash=?').run(salt, hashed, u.id, u.password_hash);
          if (!update.changes) throw error(409, 'Аккаунтын төлөв өөрчлөгдсөн байна. Дахин нэвтэрнэ үү.');
        }
        db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id); session(req, res, u.id);
      } else throw error(404, 'Үйлдэл олдсонгүй.');
      send(res, 200, { user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(u.id)) });
    } catch (e) { send(res, e.status || 500, { error: e.status ? e.message : 'Серверийн алдаа гарлаа. Дахин оролдоно уу.' }); }
  }
  return { current, handle };
}
module.exports = { createAuth };
