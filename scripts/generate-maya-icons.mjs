// Generates original Maya desktop app & tray icons (PNG + multi-resolution ICO) with zero external dependencies.
// Usage: node scripts/generate-maya-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ICONS_DIR = path.resolve('showcase/tauri/src-tauri/icons');

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Renders Maya's luminous 3D neural-orb icon: razor-sharp dark squircle + cyan-violet glowing orb + 3D orbital halo + crisp starlight core. */
function renderMayaIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const px = 2 / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half;
      const ny = (y + 0.5 - half) / half;

      // Crisp superellipse (squircle) icon shape with 1.5px anti-aliased edge
      const sq = Math.pow(Math.pow(Math.abs(nx), 4.6) + Math.pow(Math.abs(ny), 4.6), 1 / 4.6);
      const mask = 1 - smooth(0.91 - px, 0.91 + px, sq);
      if (mask <= 0) continue;

      const dist = Math.hypot(nx, ny);
      const tint = clamp((nx * 0.7 - ny * 0.5) * 0.65 + 0.5);

      // Deep midnight-indigo obsidian background
      let r = 7 + 12 * (1 - clamp(dist));
      let g = 13 + 22 * (1 - clamp(dist));
      let b = 26 + 38 * (1 - clamp(dist));

      // Subtle sleek glass border rim
      const rim = smooth(0.865, 0.895, sq) * (1 - smooth(0.895, 0.915, sq));
      r += rim * 38;
      g += rim * 128;
      b += rim * 145;

      // Ambient nebula glow behind orb
      const glow = Math.exp(-dist * dist * 3.8);
      r += glow * (28 + tint * 110);
      g += glow * (165 - tint * 45);
      b += glow * (195 + tint * 45);

      // Orbital ring coordinates (tilted 24 deg)
      const ca = Math.cos(-0.42), sa = Math.sin(-0.42);
      const rx = nx * ca - ny * sa;
      const ry = (nx * sa + ny * ca) * 2.5;
      const ringD = Math.abs(Math.hypot(rx, ry) - 0.68);
      const ringAlpha = 1 - smooth(0.018, 0.055, ringD);
      const ringDepth = smooth(-0.3, 0.35, ry);

      // Back half of orbital ring (drawn BEFORE the sphere so it goes behind!)
      if (ringAlpha > 0 && ry < 0) {
        const k = ringAlpha * (0.38 + 0.35 * ringDepth);
        r += k * 85;
        g += k * 215;
        b += k * 235;
      }

      // 3D Luminous Orb
      const orbR = 0.45;
      if (dist < orbR + px * 2) {
        const edge = 1 - smooth(orbR - px * 1.4, orbR + px * 1.4, dist);
        const u = Math.min(1, dist / orbR);
        const z = Math.sqrt(Math.max(0, 1 - u * u));
        const lx = -0.36, ly = -0.44, lz = 0.82;
        const lam = clamp((nx / orbR) * lx + (ny / orbR) * ly + z * lz, 0, 1);
        const fresnel = Math.pow(1 - z, 2.4);
        const spec = Math.pow(clamp((nx / orbR) * (-0.28) + (ny / orbR) * (-0.34) + z * 0.89, 0, 1), 16);

        const sr = (22 + tint * 140) * (0.32 + 0.72 * lam) + fresnel * 95 + spec * 180;
        const sg = (210 - tint * 65) * (0.32 + 0.72 * lam) + fresnel * 225 + spec * 220;
        const sb = (230 + tint * 25) * (0.32 + 0.72 * lam) + fresnel * 245 + spec * 240;

        r = r * (1 - edge) + sr * edge;
        g = g * (1 - edge) + sg * edge;
        b = b * (1 - edge) + sb * edge;
      }

      // Inner starlight heart (soft luminous core + delicate 4-point star)
      const core = Math.exp(-(nx * nx + ny * ny) * 26);
      const star = (Math.exp(-Math.abs(nx) * 24) * Math.exp(-Math.abs(ny) * 6.5)
        + Math.exp(-Math.abs(ny) * 24) * Math.exp(-Math.abs(nx) * 6.5)) * 0.48;
      const hi = clamp(core * 0.88 + star);
      r = r * (1 - hi) + 242 * hi;
      g = g * (1 - hi) + 255 * hi;
      b = b * (1 - hi) + 255 * hi;

      // Front half of orbital ring (drawn OVER the sphere!)
      if (ringAlpha > 0 && ry >= 0) {
        const k = ringAlpha * (0.72 + 0.28 * ringDepth);
        r = r * (1 - k * 0.55) + 145 * k;
        g = g * (1 - k * 0.55) + 255 * k;
        b = b * (1 - k * 0.55) + 245 * k;
      }

      const idx = (y * size + x) * 4;
      buf[idx] = clamp(Math.round(r), 0, 255);
      buf[idx + 1] = clamp(Math.round(g), 0, 255);
      buf[idx + 2] = clamp(Math.round(b), 0, 255);
      buf[idx + 3] = clamp(Math.round(mask * 255), 0, 255);
    }
  }
  return encodePng(size, size, buf);
}

function encodeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = 6 + entries.length * 16;
  const dir = [];
  for (const { size, png } of entries) {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    dir.push(e);
  }
  return Buffer.concat([header, ...dir, ...entries.map((e) => e.png)]);
}

const PNG_TARGETS = [
  ['32x32.png', 32],
  ['64x64.png', 64],
  ['128x128.png', 128],
  ['128x128@2x.png', 256],
  ['icon.png', 512],
  ['Square30x30Logo.png', 30],
  ['Square44x44Logo.png', 44],
  ['Square71x71Logo.png', 71],
  ['Square89x89Logo.png', 89],
  ['Square107x107Logo.png', 107],
  ['Square142x142Logo.png', 142],
  ['Square150x150Logo.png', 150],
  ['Square284x284Logo.png', 284],
  ['Square310x310Logo.png', 310],
  ['StoreLogo.png', 50],
];

const cache = new Map();
const pngOf = (s) => { if (!cache.has(s)) cache.set(s, renderMayaIcon(s)); return cache.get(s); };
for (const [name, size] of PNG_TARGETS) {
  fs.writeFileSync(path.join(ICONS_DIR, name), pngOf(size));
}
const ico = encodeIco([16, 32, 48, 64, 128, 256].map((size) => ({ size, png: pngOf(size) })));
fs.writeFileSync(path.join(ICONS_DIR, 'icon.ico'), ico);
console.log(`Generated ${PNG_TARGETS.length} refined Maya PNG icons + multi-res icon.ico`);
