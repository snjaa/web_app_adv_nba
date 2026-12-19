// Store only hashes of session tokens, with expiry, on local disk.
import { randomBytes, createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { dataDir, getConfig } from '../config/index.js';
import { findById } from './users.service.js';
const sessions = new Map();
let disk = Promise.resolve();
const COOKIE = 'court_session';
const digest = (token) => createHash('sha256').update(token).digest('hex');
const tokenFrom = (req) =>
  /(?:^|;\s*)court_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
const cookie = (token, age) =>
  `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${getConfig().origin.startsWith('https://') ? '; Secure' : ''}`;
export async function initSessions() {
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  try {
    for (const [key, value] of JSON.parse(
      await readFile(resolve(dataDir, 'sessions.json'), 'utf8')
    ))
      if (value.until > Date.now()) sessions.set(key, value);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}
function persist() {
  for (const [k, v] of sessions) if (v.until <= Date.now()) sessions.delete(k);
  const text = JSON.stringify([...sessions]);
  disk = disk
    .catch(() => {})
    .then(async () => {
      await writeFile(resolve(dataDir, 'sessions.tmp'), text, { mode: 0o600 });
      await rename(resolve(dataDir, 'sessions.tmp'), resolve(dataDir, 'sessions.json'));
    });
  return disk;
}
export async function currentUser(req) {
  const token = tokenFrom(req);
  if (!token) return null;
  const key = digest(token);
  const s = sessions.get(key);
  if (!s || s.until <= Date.now()) return null;
  return findById(s.id);
}
export async function endSession(req, res) {
  const token = tokenFrom(req);
  if (token && sessions.delete(digest(token))) await persist();
  res.setHeader('Set-Cookie', cookie('', 0));
}
export async function startSession(req, res, userId) {
  await endSession(req, res);
  const token = randomBytes(32).toString('hex'),
    key = digest(token),
    until = Date.now() + 86400000;
  sessions.set(key, { id: userId, until });
  await persist();
  res.setHeader('Set-Cookie', cookie(token, 86400));
}
