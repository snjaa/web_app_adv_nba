// Paths and environment settings shared by the whole backend.
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = dirname(dirname(fileURLToPath(import.meta.url)));
export const projectRoot = resolve(backendDir, '..');
export const frontendDir = resolve(projectRoot, 'frontend');
export let dataDir = resolve(process.env.DATA_DIR || resolve(backendDir, 'data'));

// Reads .env from the project root. A missing file is fine.
export function loadEnv() {
  try {
    process.loadEnvFile(resolve(projectRoot, '.env'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  dataDir = resolve(process.env.DATA_DIR || resolve(backendDir, 'data'));
}

export function getConfig() {
  const port = Number(process.env.PORT || 3000);
  const origin = new URL(process.env.PUBLIC_ORIGIN || `http://localhost:${port}`).origin;
  const production = process.env.NODE_ENV === 'production';
  if (production && !origin.startsWith('https://'))
    throw Error('Production requires an HTTPS PUBLIC_ORIGIN');
  return {
    port,
    origin,
    host: process.env.HOST || '127.0.0.1',
    allowedHosts: production
      ? [new URL(origin).host]
      : [...new Set([new URL(origin).host, `localhost:${port}`, `127.0.0.1:${port}`])],
    allowedOrigins: production
      ? [origin]
      : [...new Set([origin, `http://localhost:${port}`, `http://127.0.0.1:${port}`])],
    sportradarKey: process.env.SPORTRADAR_API_KEY,
  };
}
