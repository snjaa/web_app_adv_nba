// Local account storage: data/users.json plus password hashing.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { dataDir } from '../config/index.js';
import { defaultPreferences } from '../validators/preferences.js';

import { usernameKey } from '../../frontend/js/core/signup-rules.js';

let users = [];
let disk = Promise.resolve();
const hash = (password, salt) => scryptSync(password, salt, 64);

export async function initUsers() {
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  try {
    users = JSON.parse(await readFile(resolve(dataDir, 'users.json'), 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}

function persist() {
  const text = JSON.stringify(users);
  disk = disk
    .catch(() => {})
    .then(async () => {
      await writeFile(resolve(dataDir, 'users.tmp'), text, { mode: 0o600 });
      await rename(resolve(dataDir, 'users.tmp'), resolve(dataDir, 'users.json'));
    });
  return disk;
}

export const findById = async (id) => users.find((u) => u.id === id);
export const findByEmail = async (email) => users.find((u) => u.email === email);

export const findByIdentity = async (identity) =>
  users.find(
    (u) =>
      (identity.email && u.email === identity.email) ||
      (identity.phone && u.phone === identity.phone) ||
      (identity.username && u.usernameKey === identity.username)
  );

export async function createUser(email, password, username, phone) {
  const salt = randomBytes(16).toString('hex');
  const user = {
    id: randomBytes(16).toString('hex'),
    email,
    salt,
    usernameKey: usernameKey(username),
    phone,
    password: hash(password, salt).toString('hex'),
    profile: { favoriteTeam: '', proInterest: false },
    preferences: defaultPreferences(),
  };
  if (
    users.some((u) => u.email === email || u.usernameKey === user.usernameKey || u.phone === phone)
  )
    throw Object.assign(Error('Duplicate account'), { code: 11000 });
  users.push(user);
  await persist();
  return user;
}

export const passwordMatches = (user, password) =>
  timingSafeEqual(hash(password, user.salt), Buffer.from(user.password, 'hex'));

export async function saveProfile(user, p) {
  if (p.username !== undefined) {
    const key = usernameKey(p.username);
    if (users.some((other) => other.id !== user.id && other.usernameKey === key)) return false;
    user.usernameKey = key;
  }
  user.profile = { favoriteTeam: p.favoriteTeam, proInterest: p.proInterest };
  await persist();
  return true;
}

export async function savePreferences(user, p) {
  user.preferences = {
    players: p.players,
    teams: p.teams,
    theme: p.theme,
    themeTeam: p.themeTeam,
    appearance: p.appearance,
  };
  await persist();
}
