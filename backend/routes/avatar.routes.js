import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { dataDir } from '../config/index.js';
import { json, readJsonBody } from '../utils/http.js';
import { tooManyAttempts } from '../middleware/rate-limit.js';
import { syncArenaUsers } from '../arena/local.js';
import { findById, updatePhoto } from '../services/users.service.js';
import { photoPath, readPhoto, preset, avatarHeaders } from '../services/avatar.js';

export async function discard(path) {
  if (photoPath.test(path))
    await unlink(join(dataDir, path)).catch((e) => {
      if (e.code !== 'ENOENT') console.error('Local avatar cleanup failed');
    });
}
export async function avatarRoutes({ url, req, res, user }) {
  const path = url.pathname;
  if (photoPath.test(path) && req.method === 'GET') {
    const owner = await findById(path.split('/')[2]);
    const bytes = owner?.avatar === path && (await readFile(join(dataDir, path)).catch(() => null));
    if (!bytes) json(res, { error: 'Photo unavailable.' }, 404);
    else {
      res.writeHead(200, avatarHeaders(path));
      res.end(bytes);
    }
    return true;
  }
  if (path !== '/api/avatar' || req.method !== 'POST') return false;
  if (!user) json(res, { error: 'Please sign in.' }, 401);
  else if (tooManyAttempts('avatar:' + user.id))
    json(res, { error: 'Try again in one minute.' }, 429);
  else {
    let patch;
    try {
      const type = req.headers['content-type'].split(';')[0];
      if (type === 'application/json') {
        const body = await readJsonBody(req);
        patch =
          typeof body?.frame === 'boolean'
            ? { frame: body.frame }
            : { avatar: preset(body?.preset) };
      } else {
        const { ext, body } = await readPhoto(req, type);
        const avatar = '/avatars/' + user.id + '/' + crypto.randomUUID() + '.' + ext;
        await mkdir(join(dataDir, 'avatars', user.id), { recursive: true });
        await writeFile(join(dataDir, avatar), body, { flag: 'wx', mode: 0o600 });
        patch = { avatar };
      }
      const old = await updatePhoto(user, patch);
      if ('avatar' in patch) await discard(old);
    } catch (e) {
      await discard(patch?.avatar);
      if (![400, 413].includes(e.status)) throw e;
      json(res, { error: e.message }, e.status);
      return true;
    }
    syncArenaUsers();
    json(res, { ok: true, ...patch });
  }
  return true;
}
