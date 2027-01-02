// Local account storage: data/users.json plus password hashing.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { dataDir } from '../config/index.js';
import { nextPreferences, defaultPreferences } from '../validators/preferences.js';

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

// Serialize removals with updates. Publish a removal only after the atomic rename
// succeeds, so a failed write remains retryable and a queued save cannot undo it.
export async function updatePhoto(user, patch) {
  return persist(null, { user, patch });
}
function persist(remove = null, update = null) {
  disk = disk
    .catch(() => {})
    .then(async () => {
      if (remove && !users.includes(remove)) return false;
      if (update && !users.includes(update.user)) throw Error('Account unavailable.');
      if (update?.input) {
        const preferences = nextPreferences(update.user.preferences, update.input);
        if (!preferences) return null;
        update.patch = { preferences };
      }
      const text = JSON.stringify(
        users
          .filter((u) => u !== remove)
          .map((u) => (u === update?.user ? { ...u, ...update.patch } : u))
      );
      await writeFile(resolve(dataDir, 'users.tmp'), text, { mode: 0o600 });
      await rename(resolve(dataDir, 'users.tmp'), resolve(dataDir, 'users.json'));
      if (update) {
        const old = update.user.avatar;
        Object.assign(update.user, update.patch);
        return update.input ? update.patch.preferences : old;
      }
      if (remove) users.splice(users.indexOf(remove), 1);
      return true;
    });
  return disk;
}

export const deleteUser = (user) => persist(user);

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
    displayName: username,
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
    user.displayName = p.username;
  }
  if (p.displayName !== undefined) user.displayName = p.displayName;
  user.profile = { favoriteTeam: p.favoriteTeam, proInterest: p.proInterest };
  await persist();
  return true;
}

export async function savePreferences(user, p) {
  return persist(null, { user, input: p });
}

export const arenaUsers = () =>
  users.map((u) => ({
    id: u.id,
    username: u.usernameKey ?? null,
    displayName: u.displayName || u.usernameKey || null,
    avatar: u.avatar ?? null,
    favorite: u.profile?.favoriteTeam || '',
  }));
