// Serves the frontend/ folder and rejects unknown /api paths.
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { frontendDir } from '../config/index.js';
import { json } from '../utils/http.js';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

export async function staticRoutes({ url, req, res }) {
  if (url.pathname.startsWith('/api/')) {
    json(res, { error: 'Not found' }, 404);
    return true;
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    json(res, { error: 'Method not allowed' }, 405);
    return true;
  }
  const pathname = decodeURIComponent(url.pathname).replace(/^\/courtside(?=\/|$)/, '');
  const path = resolve(
    frontendDir,
    '.' + (pathname === '/' || pathname === '' ? '/index.html' : pathname)
  );
  if (!path.startsWith(frontendDir + '/')) {
    json(res, { error: 'Forbidden' }, 403);
    return true;
  }
  try {
    const content = await readFile(path);
    res.writeHead(200, {
      'Content-Type': types[extname(path).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    json(res, { error: 'Not found' }, 404);
  }
  return true;
}
