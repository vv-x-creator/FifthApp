// Draws the app icons (a pet on an LCD background) without any image library.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const ART = [
  '..##......##..',
  '.#oo#....#oo#.',
  '.#ooo####ooo#.',
  '.#oooooooooo#.',
  '#oooooooooooo#',
  '#ooo#oooo#ooo#',
  '#ooo#oooo#ooo#',
  '#oooooooooooo#',
  '#oooo#oo#oooo#',
  '#ooooo##ooooo#',
  '.#oooooooooo#.',
  '..##########..',
  '...##....##...',
];
const COLORS = { '.': [0xe4, 0x52, 0x3f], o: [0xfb, 0xe9, 0xb7], '#': [0x3b, 0x16, 0x10] };

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function icon(size) {
  const cell = Math.floor((size * 0.62) / 14); // stays inside the maskable safe zone
  const left = Math.floor((size - cell * 14) / 2);
  const top = Math.floor((size - cell * ART.length) / 2);
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = ART[Math.floor((y - top) / cell)]?.[Math.floor((x - left) / cell)] ?? '.';
      raw.set(COLORS[c], y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [180, 192, 512]) writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), icon(size));
