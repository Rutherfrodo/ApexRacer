// Generates crisp anti-aliased PNG icons for APEX Racing (PWA & Android launcher)
// using only Node.js built-in modules (fs, zlib, path).
import fs from "fs";
import path from "path";
import zlib from "zlib";

const outDir = path.resolve("icons");
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function writePng(filePath, size, drawPixel) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  let p = 0;
  for (let y = 0; y < size; y++) {
    raw[p++] = 0; // filter none
    for (let x = 0; x < size; x++) {
      // 2x2 supersampling for smooth edges
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < 2; sy++) {
        for (let sx = 0; sx < 2; sx++) {
          const u = (x + (sx + 0.5) * 0.5) / size;
          const v = (y + (sy + 0.5) * 0.5) / size;
          const col = drawPixel(u, v);
          r += col[0];
          g += col[1];
          b += col[2];
          a += col[3];
        }
      }
      raw[p++] = Math.round(r / 4);
      raw[p++] = Math.round(g / 4);
      raw[p++] = Math.round(b / 4);
      raw[p++] = Math.round(a / 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
  a[3] + (b[3] - a[3]) * t,
];

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function sdSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1, vy = y2 - y1;
  const wx = px - x1, wy = py - y1;
  const t = clamp01((wx * vx + wy * vy) / (vx * vx + vy * vy));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function makeIcon(maskable) {
  const s = maskable ? 0.68 : 0.86;
  return (u, v) => {
    // Background gradient (#0b1427 -> #1c3156)
    const g = clamp01(1 - Math.hypot(u - 0.25, v - 0.15) * 0.95);
    let col = mix([11, 20, 39, 255], [30, 52, 92, 255], g);

    // Rounded badge border when not maskable
    if (!maskable) {
      const bd = sdRoundedRect(u, v, 0.5, 0.5, 0.46, 0.46, 0.14);
      if (bd > 0) return [0, 0, 0, 0];
      if (bd > -0.022) col = mix(col, [130, 180, 255, 255], 0.35);
    }

    // Transform into safe icon space
    const x = (u - 0.5) / s + 0.5;
    const y = (v - 0.5) / s + 0.5;

    // Stylized racing kerb arc behind apex
    const arcDist = Math.abs(Math.hypot(x - 0.5, y - 0.68) - 0.34);
    if (arcDist < 0.042 && y < 0.62 && y > 0.28) {
      const angle = Math.atan2(y - 0.68, x - 0.5);
      const stripe = Math.floor((angle + 4) * 7.5) % 2 === 0;
      col = stripe ? [217, 59, 59, 255] : [241, 241, 238, 255];
    }

    // Apex chevron "A" track mark
    const leftLeg = sdSegment(x, y, 0.21, 0.78, 0.5, 0.18);
    const rightLeg = sdSegment(x, y, 0.5, 0.18, 0.79, 0.78);
    const leg = Math.min(leftLeg, rightLeg);
    if (leg < 0.068) {
      col = [234, 241, 255, 255];
    }
    if (leg < 0.044) {
      col = mix([121, 217, 244, 255], [130, 180, 255, 255], clamp01(y));
    }

    // Top-down mini F1 car silhouette centered inside the apex
    const body = sdRoundedRect(x, y, 0.5, 0.55, 0.065, 0.145, 0.045);
    const nose = sdRoundedRect(x, y, 0.5, 0.37, 0.024, 0.06, 0.015);
    const fw = sdRoundedRect(x, y, 0.5, 0.32, 0.115, 0.019, 0.008);
    const rw = sdRoundedRect(x, y, 0.5, 0.72, 0.095, 0.021, 0.008);
    const wheels = Math.min(
      sdRoundedRect(x, y, 0.405, 0.43, 0.028, 0.042, 0.008),
      sdRoundedRect(x, y, 0.595, 0.43, 0.028, 0.042, 0.008),
      sdRoundedRect(x, y, 0.405, 0.65, 0.03, 0.046, 0.008),
      sdRoundedRect(x, y, 0.595, 0.65, 0.03, 0.046, 0.008)
    );
    if (wheels < 0) col = [11, 18, 27, 255];
    if (fw < 0 || rw < 0) col = [29, 39, 51, 255];
    if (body < 0 || nose < 0) col = [121, 217, 244, 255];
    // Cockpit
    if (sdRoundedRect(x, y, 0.5, 0.54, 0.035, 0.045, 0.016) < 0) col = [21, 43, 66, 255];
    if (sdRoundedRect(x, y, 0.5, 0.535, 0.016, 0.018, 0.014) < 0) col = [255, 255, 255, 255];

    return col;
  };
}

writePng(path.join(outDir, "pwa-192x192.png"), 192, makeIcon(false));
writePng(path.join(outDir, "pwa-512x512.png"), 512, makeIcon(false));
writePng(path.join(outDir, "pwa-maskable-512x512.png"), 512, makeIcon(true));
writePng(path.join(outDir, "apple-touch-icon.png"), 180, makeIcon(true));
console.log("Generated icons in", outDir);
