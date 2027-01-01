#!/usr/bin/env node
// Draws the RENATKO icons (source + StatusBarSizer + apple-touch-icon) as PNG without any dependencies.
//   node tools/icons.mjs

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---------- PNG ----------
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- colours and SDF helpers (all coordinates are 0..1 of the icon size) ----------
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const CREAM = hex("#f4f3f1");
const MUTED = hex("#cbc9d4");
const MINT = hex("#9fd0ae");
const BG_TOP = hex("#1e1e28");
const BG_BOTTOM = hex("#07070a");

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (edge, x) => clamp(0.5 - x / edge, 0, 1);

function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdCircle(x, y, cx, cy, r) {
  return Math.hypot(x - cx, y - cy) - r;
}
function sdSegment(x, y, ax, ay, bx, by, halfWidth) {
  const pax = x - ax, pay = y - ay, bax = bx - ax, bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h) - halfWidth;
}
// Ring arc: circle of radius r around (cx, cy), angles measured in degrees, 0 = up, clockwise.
function sdArc(x, y, cx, cy, r, thickness, fromDeg, toDeg) {
  const dx = x - cx, dy = y - cy;
  let ang = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const mid = (fromDeg + toDeg) / 2, half = (toDeg - fromDeg) / 2;
  let delta = ang - mid;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  const ring = Math.abs(Math.hypot(dx, dy) - r) - thickness / 2;
  const cap = Math.abs(delta) - half;
  const along = (cap * Math.PI * r) / 180;
  return Math.max(ring, along);
}
function over(dst, src, coverage) {
  if (coverage <= 0) return dst;
  const a = clamp(coverage, 0, 1) * (src[3] ?? 1);
  dst[0] = dst[0] * (1 - a) + src[0] * a;
  dst[1] = dst[1] * (1 - a) + src[1] * a;
  dst[2] = dst[2] * (1 - a) + src[2] * a;
  dst[3] = 1;
  return dst;
}

function background(x, y) {
  const col = mix(BG_TOP, BG_BOTTOM, clamp((y - 0.05) / 0.95, 0, 1));
  const glow = Math.max(0, 1 - Math.hypot(x - 0.22, y - 0.12) / 0.75) ** 2 * 0.28;
  const shade = Math.max(0, 1 - Math.hypot(x - 0.9, y - 1.0) / 0.6) ** 2 * 0.35;
  return [col[0] * (1 - shade) + 20 * glow, col[1] * (1 - shade) + 20 * glow, col[2] * (1 - shade) + 30 * glow];
}

// ---------- the two drawings ----------
function sourcePixel(x, y) {
  const px = 1 / 512;
  const aa = (d) => smooth(px * 1.15, d);

  // squircle-ish rounded square
  const plate = sdRoundRect(x, y, 0.5, 0.5, 0.5, 0.5, 0.235);
  if (plate > 0.01) return null;
  let out = [...background(x, y), 1];

  // inner hairline
  const hairline = Math.abs(sdRoundRect(x, y, 0.5, 0.5, 0.462, 0.462, 0.205)) - 0.0035;
  over(out, [...CREAM, 0.14], aa(hairline));

  // geometric R
  const stem = sdRoundRect(x, y, 0.335, 0.5, 0.04, 0.235, 0.028);
  const bowlOuter = sdRoundRect(x, y, 0.49, 0.385, 0.195, 0.125, 0.125);
  const bowlInner = sdRoundRect(x, y, 0.485, 0.385, 0.105, 0.062, 0.062);
  const leg = sdSegment(x, y, 0.49, 0.5, 0.705, 0.725, 0.043);
  const r = Math.min(Math.min(stem, bowlOuter), leg);
  const shape = Math.max(r, -bowlInner);
  over(out, [...CREAM, 1], aa(shape));

  // mint accent dot
  const dot = sdCircle(x, y, 0.715, 0.3, 0.038);
  over(out, [...MINT, 1], aa(dot));

  // soft inner top highlight
  const top = Math.max(0, 1 - Math.hypot(x - 0.5, y - 0.0) / 0.55) ** 2 * 0.05;
  over(out, [...CREAM, top], 1);
  return out;
}

function tweakPixel(x, y) {
  const px = 1 / 512;
  const aa = (d) => smooth(px * 1.15, d);
  const plate = sdRoundRect(x, y, 0.5, 0.5, 0.5, 0.5, 0.235);
  if (plate > 0.01) return null;
  let out = [...background(x, y), 1];

  const hairline = Math.abs(sdRoundRect(x, y, 0.5, 0.5, 0.462, 0.462, 0.205)) - 0.0035;
  over(out, [...CREAM, 0.14], aa(hairline));

  // status bar capsule
  const capOuter = sdRoundRect(x, y, 0.5, 0.31, 0.39, 0.115, 0.115);
  over(out, [12, 12, 16, 1], aa(capOuter));
  const capBorder = Math.abs(sdRoundRect(x, y, 0.5, 0.31, 0.39, 0.115, 0.115)) - 0.0045;
  over(out, [...CREAM, 0.24], aa(capBorder));

  // clock
  const clockRing = Math.abs(sdCircle(x, y, 0.235, 0.31, 0.05)) - 0.008;
  over(out, [...CREAM, 1], aa(clockRing));
  over(out, [...CREAM, 1], aa(sdSegment(x, y, 0.235, 0.31, 0.235, 0.278, 0.007)));
  over(out, [...CREAM, 1], aa(sdSegment(x, y, 0.235, 0.31, 0.261, 0.31, 0.007)));

  // cellular bars
  const bars = [
    [0.355, 0.03],
    [0.39, 0.052],
    [0.425, 0.074],
    [0.46, 0.096],
  ];
  for (const [bx, bh] of bars) {
    over(out, [...CREAM, 1], aa(sdRoundRect(x, y, bx, 0.372 - bh / 2, 0.011, bh / 2, 0.008)));
  }

  // wi-fi
  const wx = 0.585, wy = 0.352;
  over(out, [...CREAM, 1], aa(sdArc(x, y, wx, wy, 0.074, 0.016, -48, 48)));
  over(out, [...CREAM, 1], aa(sdArc(x, y, wx, wy, 0.047, 0.016, -48, 48)));
  over(out, [...CREAM, 1], aa(sdCircle(x, y, wx, wy, 0.014)));

  // battery
  const batBorder = Math.abs(sdRoundRect(x, y, 0.775, 0.31, 0.062, 0.038, 0.022)) - 0.0075;
  over(out, [...CREAM, 1], aa(batBorder));
  over(out, [...CREAM, 1], aa(sdRoundRect(x, y, 0.763, 0.31, 0.036, 0.019, 0.01)));
  over(out, [...CREAM, 1], aa(sdRoundRect(x, y, 0.844, 0.31, 0.011, 0.013, 0.006)));

  // resize brackets in mint
  const t = 0.011;
  const brackets = [
    [0.1, 0.13, 0.185, 0.13],
    [0.1, 0.13, 0.1, 0.215],
    [0.815, 0.13, 0.9, 0.13],
    [0.9, 0.13, 0.9, 0.215],
    [0.1, 0.49, 0.185, 0.49],
    [0.1, 0.405, 0.1, 0.49],
    [0.815, 0.49, 0.9, 0.49],
    [0.9, 0.405, 0.9, 0.49],
  ];
  for (const [ax, ay, bx, by] of brackets) over(out, [...MINT, 1], aa(sdSegment(x, y, ax, ay, bx, by, t)));

  // horizontal double arrow: the size control
  over(out, [...MINT, 1], aa(sdSegment(x, y, 0.27, 0.69, 0.73, 0.69, 0.011)));
  over(out, [...MINT, 1], aa(sdSegment(x, y, 0.27, 0.69, 0.325, 0.64, 0.011)));
  over(out, [...MINT, 1], aa(sdSegment(x, y, 0.27, 0.69, 0.325, 0.74, 0.011)));
  over(out, [...MINT, 1], aa(sdSegment(x, y, 0.73, 0.69, 0.675, 0.64, 0.011)));
  over(out, [...MINT, 1], aa(sdSegment(x, y, 0.73, 0.69, 0.675, 0.74, 0.011)));

  return out;
}

function render(size, pixelFn) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = 4;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = (px + (sx + 0.5) / ss) / size;
          const y = (py + (sy + 0.5) / ss) / size;
          const c = pixelFn(x, y);
          if (c) {
            r += c[0] * c[3];
            g += c[1] * c[3];
            b += c[2] * c[3];
            a += c[3];
          }
        }
      }
      const n = ss * ss;
      const alpha = a / n;
      const i = (py * size + px) * 4;
      if (alpha > 0.0001) {
        rgba[i] = Math.round(r / a);
        rgba[i + 1] = Math.round(g / a);
        rgba[i + 2] = Math.round(b / a);
        rgba[i + 3] = Math.round(alpha * 255);
      }
    }
  }
  return encodePNG(size, size, rgba);
}

const outputs = [
  [path.join(root, "source", "icon.png"), 512, sourcePixel],
  [path.join(root, "source", "tweaks", "StatusBarSizer", "icon.png"), 512, tweakPixel],
  [path.join(root, "docs", "assets", "apple-touch-icon.png"), 180, sourcePixel],
];

for (const [file, size, fn] of outputs) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const png = render(size, fn);
  fs.writeFileSync(file, png);
  console.log(`icons: ${path.relative(root, file)} (${size}x${size}, ${png.length} bytes)`);
}
