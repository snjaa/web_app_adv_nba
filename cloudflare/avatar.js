import { validUsername, usernameKey } from '../frontend/js/core/signup-rules.js';
import { readPhoto, preset, avatarHeaders, photoPath } from '../backend/services/avatar.js';

export async function photo(request, path, env) {
  if (request.method !== 'GET' || !photoPath.test(path)) return new Response(null, { status: 404 });
  // The pointer is authoritative even if R2 cleanup is waiting for a retry.
  const owner = path.split('/')[2];
  const live = await env.DB.prepare('SELECT 1 FROM arena_profiles WHERE id=? AND avatar_path=?')
    .bind(owner, path)
    .first();
  const entry = live && (await env.IMAGES.get(path.slice(1)));
  if (!entry) return new Response(null, { status: 404 });
  const headers = { ...avatarHeaders(path), ETag: entry.httpEtag };
  return request.headers.get('If-None-Match') === entry.httpEtag
    ? new Response(null, { status: 304, headers })
    : new Response(entry.body, { headers });
}
export async function cleanup(env, uid) {
  const key = await env.DB.prepare('SELECT path FROM arena_cleanup WHERE path GLOB ? LIMIT 1')
    .bind('avatars/' + uid + '/*')
    .first();
  if (!key || !photoPath.test('/' + key.path)) return;
  await env.IMAGES.delete(key.path);
  await env.DB.prepare('DELETE FROM arena_cleanup WHERE path=?').bind(key.path).run();
}
export async function available(env, user, name, json) {
  if (!user) return json({ error: 'Please sign in.' }, 401);
  if (!validUsername(name)) return json({ error: 'Invalid username.' }, 400);
  if (!(await env.NBA_LIMIT.limit({ key: 'check-name:' + user.id })).success)
    return json({ error: 'Please wait a minute.' }, 429);
  const taken = await env.DB.prepare('SELECT 1 FROM users WHERE username_key=? AND id<>?')
    .bind(usernameKey(name), user.id)
    .first();
  return json({ available: !taken });
}
export async function changeAvatar(request, url, env, user, json, readJSON) {
  if (!user) return json({ error: 'Please sign in.' }, 401);
  if (request.method !== 'POST' || request.headers.get('Origin') !== url.origin)
    return json({ error: 'Invalid origin or method.' }, 403);
  if (!(await env.AUTH_LIMIT.limit({ key: 'avatar:' + user.id })).success)
    return json({ error: 'Too many changes. Try again in one minute.' }, 429);
  const type = request.headers.get('Content-Type')?.split(';')[0];
  let path, key;
  try {
    if (type === 'application/json') {
      const body = await readJSON(request);
      if (typeof body?.frame === 'boolean') {
        await env.DB.prepare('UPDATE users SET avatar_frame=? WHERE id=?')
          .bind(+body.frame, user.id)
          .run();
        return json({ ok: true, frame: body.frame });
      }
      path = preset(body?.preset);
    } else {
      const image = await readPhoto(request.body, type);
      key = 'avatars/' + user.id + '/' + crypto.randomUUID() + '.' + image.ext;
      path = '/' + key;
      await env.IMAGES.put(key, image.body, {
        httpMetadata: { contentType: avatarHeaders(path)['Content-Type'] },
      });
    }
    await env.DB.prepare(
      'INSERT INTO arena_profiles(id,avatar_path,entered_arena) VALUES(?,?,0) ON CONFLICT(id) DO UPDATE SET avatar_path=excluded.avatar_path'
    )
      .bind(user.id, path)
      .run();
  } catch (e) {
    // Do not remove a committed object if D1 acknowledgement was interrupted.
    if (key) {
      const current = await env.DB.prepare('SELECT avatar_path FROM arena_profiles WHERE id=?')
        .bind(user.id)
        .first();
      if (current?.avatar_path !== path) await env.IMAGES.delete(key);
    }
    if (e.status === 400 || e.status === 413) return json({ error: e.message }, e.status);
    throw e;
  }
  await cleanup(env, user.id).catch(() => console.error('Avatar cleanup queued'));
  return json({ ok: true, avatar: path });
}
