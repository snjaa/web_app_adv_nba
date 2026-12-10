import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const target = process.argv[2];
if (!['--local', '--remote'].includes(target)) {
  throw new Error('Usage: node scripts/upload-images.mjs --local|--remote');
}
const wrangler = resolve('node_modules/wrangler/bin/wrangler.js');
const mime = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  avif: 'image/avif', gif: 'image/gif', svg: 'image/svg+xml',
};
const config = JSON.parse(await readFile('wrangler.json', 'utf8'));
const bucket = config.r2_buckets.find(item => item.binding === 'IMAGES')?.bucket_name;
if (!bucket) throw new Error('Set the bucket_name for IMAGES in wrangler.json');

async function uploadDirectory(directory, prefix = '') {
  let count = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    const key = prefix + entry.name;
    if (entry.isDirectory()) {
      count += await uploadDirectory(path, key + '/');
      continue;
    }
    const contentType = mime[entry.name.split('.').at(-1).toLowerCase()];
    if (!entry.isFile() || !contentType) continue;
    if (!/^(?:[\w-]+\/)*[\w.-]+$/.test(key)) throw new Error(`Unsupported image path: ${key}`);
    const result = spawnSync(process.execPath, [
      wrangler, 'r2', 'object', 'put', `${bucket}/${key}`,
      '--file', path, '--content-type', contentType, target,
    ], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Upload failed: ${key}`);
    count++;
  }
  return count;
}

const count = await uploadDirectory(resolve('frontend/assets'));
if (count === 0) throw new Error('No supported images in frontend/assets');
console.log(`Uploaded ${count} image(s) to ${bucket} ${target}.`);
