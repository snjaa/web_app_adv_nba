// Local account storage: data/users.json plus password hashing.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { dataDir } from '../config/index.js';
import { defaultPreferences } from '../validators/preferences.js';

import { database } from './database.js';
let users = [];
let collection;
let disk = Promise.resolve();
const hash = (password, salt) => scryptSync(password, salt, 64);

export async function initUsers() {
  collection = (await database())?.collection('users');
  if (collection) return;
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

export const findById = async (id) =>
  collection ? collection.findOne({ id }) : users.find((u) => u.id === id);
export const findByEmail = async (email) =>
  collection ? collection.findOne({ email }) : users.find((u) => u.email === email);

export async function createUser(email, password) {
  const salt = randomBytes(16).toString('hex');
  const user = {
    id: randomBytes(16).toString('hex'),
    email,
    salt,
    password: hash(password, salt).toString('hex'),
    profile: { displayName: email.split('@')[0], favoriteTeam: '', proInterest: false },
    preferences: defaultPreferences(),
  };
  if (collection) await collection.insertOne(user);
  else {
    if (users.some((u) => u.email === email))
      throw Object.assign(Error('Duplicate account'), { code: 11000 });
    users.push(user);
    await persist();
  }
  return user;
}

export const passwordMatches = (user, password) =>
  timingSafeEqual(hash(password, user.salt), Buffer.from(user.password, 'hex'));

export async function saveProfile(user, p) {
  user.profile = {
    displayName: p.displayName.trim(),
    favoriteTeam: p.favoriteTeam,
    proInterest: p.proInterest,
  };
  if (collection) await collection.updateOne({ id: user.id }, { $set: { profile: user.profile } });
  else await persist();
}

export async function savePreferences(user, p) {
  user.preferences = { players: p.players, teams: p.teams, theme: p.theme, themeTeam: p.themeTeam };
  if (collection)
    await collection.updateOne({ id: user.id }, { $set: { preferences: user.preferences } });
  else await persist();
}
