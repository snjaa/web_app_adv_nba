// Host and origin checks that protect the local development server.
import { json } from '../utils/http.js';

/** Returns true when the request may continue. */
export function checkRequest(req, res, config) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  if (config.origin.startsWith('https://'))
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  if (!config.allowedHosts.includes(req.headers.host)) {
    json(res, { error: 'Invalid host' }, 403);
    return false;
  }
  if (
    ['POST', 'DELETE'].includes(req.method) &&
    (!config.allowedOrigins.includes(req.headers.origin) ||
      req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json')
  ) {
    json(res, { error: 'Invalid request origin or content type' }, 403);
    return false;
  }
  return true;
}
