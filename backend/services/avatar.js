import { deflateSync } from 'node:zlib';
import { Buffer } from 'node:buffer';
export const photoPath = /^\/avatars\/[a-zA-Z0-9_-]{1,64}\/[a-f0-9-]{36}\.(webp|png)$/;
export const formats = ['image/webp', 'application/x-courtside-rgb'];
export const avatarHeaders = (path) => ({
  'Content-Type': path.endsWith('.png') ? 'image/png' : 'image/webp',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'private, no-cache',
});
const size = 512;
const maxBytes = size * size * 3;
export function preset(id) {
  if (id === 'initials') return null;
  if (!['player', 'jersey', 'basketball', 'guard', 'bolt'].includes(id)) throw invalid();
  return '/avatars/default/' + id + '.svg';
}
function invalid() {
  return Object.assign(Error('Choose a valid photo and try cropping it again.'), { status: 400 });
}

// Only opaque canvas output reaches storage. Originals (including EXIF, animations,
// and potentially active content) stay in the browser. Strip encoder ICC data below.
export async function readPhoto(stream, type) {
  if (!stream || !formats.includes(type)) throw invalid();
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.byteLength;
    if (total > maxBytes) throw Object.assign(Error('Cropped image too large.'), { status: 413 });
    chunks.push(chunk);
  }
  let b = Buffer.concat(chunks);
  if (type === formats[1]) {
    if (total !== maxBytes) throw invalid();
    return { ext: 'png', body: png(b) };
  }
  // A single VP8 key frame, no extensions, alpha, animation or trailing metadata.
  const tag = (i) => b.toString('latin1', i, i + 4);
  if (total < 40 || tag(0) !== 'RIFF' || b.readUInt32LE(4) !== total - 8 || tag(8) !== 'WEBP')
    throw invalid();
  // Chromium may wrap its canvas output in VP8X with an ICC profile. Accept
  // only that extension and strip the entire profile before saving the frame.
  if (tag(12) === 'VP8X') {
    if (
      b.readUInt32LE(16) !== 10 ||
      b.readUInt32LE(20) !== 32 ||
      b.readUIntLE(24, 3) !== size - 1 ||
      b.readUIntLE(27, 3) !== size - 1 ||
      tag(30) !== 'ICCP'
    )
      throw invalid();
    const profile = b.readUInt32LE(34);
    const offset = 38 + profile + (profile % 2);
    if (offset + 28 > total || tag(offset) !== 'VP8 ') throw invalid();
    b = Buffer.concat([b.subarray(0, 12), b.subarray(offset)]);
    total = b.length;
    b.writeUInt32LE(total - 8, 4);
  }
  if (tag(12) !== 'VP8 ') throw invalid();
  const len = b.readUInt32LE(16),
    frame = b.readUIntLE(20, 3),
    part = frame >>> 5;
  if (
    len + (len % 2) !== total - 20 ||
    (frame & 17) !== 16 ||
    (frame & 14) > 6 ||
    part < 3 ||
    part + 10 >= len ||
    b.readUIntBE(23, 3) !== 0x9d012a ||
    b.readUInt16LE(26) !== size ||
    b.readUInt16LE(28) !== size
  )
    throw invalid();
  return { ext: 'webp', body: b };
}
// Browsers without a WebP canvas encoder send a fixed-size RGB buffer. Encode
// it here instead of accepting arbitrary PNG chunks or inflating user input.
function png(rgb) {
  const table = Array.from({ length: 256 }, (_, x) => {
    for (let i = 0; i < 8; i++) x = x & 1 ? 0xedb88320 ^ (x >>> 1) : x >>> 1;
    return x;
  });
  function chunk(tag, data) {
    const buf = Buffer.alloc(data.length + 12);
    buf.writeUInt32BE(data.length);
    buf.write(tag, 4);
    data.copy(buf, 8);
    let crc = -1;
    for (let i = 4; i < buf.length - 4; i++) crc = table[(crc ^ buf[i]) & 255] ^ (crc >>> 8);
    buf.writeUInt32BE(~crc >>> 0, buf.length - 4);
    return buf;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  const stride = size * 3,
    rows = Buffer.alloc(size * (stride + 1));
  for (let i = 0; i < size; i++) rgb.copy(rows, i * (stride + 1) + 1, i * stride, (i + 1) * stride);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
