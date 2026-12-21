#!/usr/bin/env node
// Procedural Yoda-Mogwai gremlin animation -> ASCII frames JSON.
// No external assets needed. Renders a soft-edged sprite at supersampled
// resolution, then quantizes to a 12-step density ramp with outline halo.
//
// Usage:  node scripts/gen-gremlin.mjs
// Env:
//   COLS=70 ROWS=28 FRAMES=36 FRAME_MS=33

import fs from "node:fs/promises";

const COLS = parseInt(process.env.COLS || "70", 10);
const ROWS = parseInt(process.env.ROWS || "28", 10);
const FRAMES = parseInt(process.env.FRAMES || "36", 10);
const FRAME_MS = parseInt(process.env.FRAME_MS || "33", 10);
const OUT = process.argv[2] || "src/data/asciiFrames.json";

const SUPER_X = 4;
const SUPER_Y = 2; // monospace cells ~2x taller than wide
const PX_W = COLS * SUPER_X;
const PX_H = ROWS * SUPER_Y;
const RAMP = " ·~+=oxz*%$@";
const TAU = Math.PI * 2;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
function hash(x, y) {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return h - Math.floor(h);
}
function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const v00 = hash(xi, yi), v10 = hash(xi + 1, yi);
  const v01 = hash(xi, yi + 1), v11 = hash(xi + 1, yi + 1);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(v00, v10, u), lerp(v01, v11, u), v);
}

function ellipseField(px, py, cx, cy, rx, ry, rot, softness) {
  const dx = px - cx, dy = py - cy;
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const lx = (dx * cs + dy * sn) / rx;
  const ly = (-dx * sn + dy * cs) / ry;
  const d = Math.sqrt(lx * lx + ly * ly);
  return 1 - smoothstep(1 - softness, 1 + softness, d);
}

function frameBuffer(t) {
  const buf = new Float32Array(PX_W * PX_H);

  const headBob = Math.sin(t * TAU) * (PX_H * 0.012);
  const bodyBob = Math.cos(t * TAU) * (PX_H * 0.008);
  const earTwL = Math.sin(t * TAU * 2 + 0.3) * 0.12;
  const earTwR = -Math.sin(t * TAU * 2 + 1.1) * 0.12;

  // blink centered at ~62% of loop, lasting ~7% of the loop
  const bp = (t - 0.58) / 0.08;
  const blink = bp >= 0 && bp <= 1 ? 1 - Math.abs(2 * bp - 1) : 0;
  const eyeOpen = 1 - blink;

  const cx = PX_W * 0.5;
  const headY = PX_H * 0.38 + headBob;
  const headRx = PX_W * 0.17;
  const headRy = PX_H * 0.21;

  // ears: tall narrow ellipses, rotated outward like Yoda/Mogwai
  const earBaseL = { x: cx - PX_W * 0.13, y: headY - PX_H * 0.05 };
  const earBaseR = { x: cx + PX_W * 0.13, y: headY - PX_H * 0.05 };
  const earRx = PX_W * 0.035;
  const earRy = PX_H * 0.20;
  const earRotL = -0.6 + earTwL;
  const earRotR = 0.6 + earTwR;
  // shift ear "center" along its long axis so the base sits on the head
  const ecL = {
    x: earBaseL.x + Math.sin(earRotL) * earRy * 0.55,
    y: earBaseL.y - Math.cos(earRotL) * earRy * 0.55,
  };
  const ecR = {
    x: earBaseR.x + Math.sin(earRotR) * earRy * 0.55,
    y: earBaseR.y - Math.cos(earRotR) * earRy * 0.55,
  };

  const bodyCy = PX_H * 0.78 + bodyBob;
  const bodyRx = PX_W * 0.20;
  const bodyRy = PX_H * 0.17;

  const handL = { x: cx - PX_W * 0.10, y: bodyCy + PX_H * 0.05 };
  const handR = { x: cx + PX_W * 0.10, y: bodyCy + PX_H * 0.05 };
  const handR2 = PX_W * 0.05;

  // eyes — big and soulful
  const eyeOffX = PX_W * 0.062;
  const eyeY = headY + PX_H * 0.01;
  const eyeRx = PX_W * 0.028;
  const eyeRyOpen = PX_H * 0.045;
  const eyeRy = eyeRyOpen * eyeOpen + PX_H * 0.004;

  // tiny nose/mouth indication
  const noseY = headY + PX_H * 0.07;

  for (let y = 0; y < PX_H; y++) {
    for (let x = 0; x < PX_W; x++) {
      let v = 0;
      // body union (use soft max via simple max — sharp enough at our res)
      v = Math.max(v, ellipseField(x, y, cx, headY, headRx, headRy, 0, 0.18));
      v = Math.max(v, ellipseField(x, y, ecL.x, ecL.y, earRx, earRy, earRotL, 0.26));
      v = Math.max(v, ellipseField(x, y, ecR.x, ecR.y, earRx, earRy, earRotR, 0.26));
      v = Math.max(v, ellipseField(x, y, cx, bodyCy, bodyRx, bodyRy, 0, 0.20));
      v = Math.max(v, ellipseField(x, y, handL.x, handL.y, handR2, handR2 * 1.1, 0, 0.28));
      v = Math.max(v, ellipseField(x, y, handR.x, handR.y, handR2, handR2 * 1.1, 0, 0.28));

      // fuzzy fur: subtle high-freq dimpling on the body
      if (v > 0.15) {
        const n = noise2(x * 0.45 + t * 6, y * 0.45);
        v *= 0.78 + 0.22 * n;
      }

      // carve eye sockets (dark holes)
      const eL = ellipseField(x, y, cx - eyeOffX, eyeY, eyeRx * 1.25, eyeRy * 1.15, 0, 0.18);
      const eR = ellipseField(x, y, cx + eyeOffX, eyeY, eyeRx * 1.25, eyeRy * 1.15, 0, 0.18);
      v -= (eL + eR) * 0.95;

      // pupils glow when open
      if (eyeOpen > 0.4) {
        const pL = ellipseField(x, y, cx - eyeOffX, eyeY, eyeRx * 0.45, eyeRy * 0.45, 0, 0.45);
        const pR = ellipseField(x, y, cx + eyeOffX, eyeY, eyeRx * 0.45, eyeRy * 0.45, 0, 0.45);
        v += (pL + pR) * 0.7 * eyeOpen;
      }

      // mouth — tiny dark slit
      const m = ellipseField(x, y, cx, noseY, PX_W * 0.022, PX_H * 0.006, 0, 0.4);
      v -= m * 0.8;

      buf[y * PX_W + x] = clamp01(v);
    }
  }
  return buf;
}

function downsample(buf) {
  const grid = [];
  for (let cy = 0; cy < ROWS; cy++) {
    const row = new Array(COLS);
    for (let cx = 0; cx < COLS; cx++) {
      let acc = 0;
      for (let sy = 0; sy < SUPER_Y; sy++) {
        for (let sx = 0; sx < SUPER_X; sx++) {
          acc += buf[(cy * SUPER_Y + sy) * PX_W + (cx * SUPER_X + sx)];
        }
      }
      const v = acc / (SUPER_X * SUPER_Y);
      let idx;
      if (v < 0.07) idx = 0;
      else idx = Math.min(RAMP.length - 1, Math.max(1, Math.round(Math.pow(v, 0.82) * (RAMP.length - 1))));
      row[cx] = idx;
    }
    grid.push(row);
  }
  return grid;
}

function gridToRows(grid) {
  const h = grid.length, w = grid[0].length;
  const outline = Array.from({ length: h }, () => new Array(w).fill(false));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] === 0) continue;
      outer: for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dy && !dx) continue;
          const ny = y + dy, nx = x + dx;
          if (ny < 0 || nx < 0 || ny >= h || nx >= w) continue;
          if (grid[ny][nx] === 0) {
            outline[y][x] = true;
            break outer;
          }
        }
      }
    }
  }
  const rows = [];
  for (let y = 0; y < h; y++) {
    let out = "";
    let inSpan = false;
    for (let x = 0; x < w; x++) {
      const ch = RAMP[grid[y][x]];
      const e = outline[y][x];
      if (e && !inSpan) {
        out += '<span class="b">';
        inSpan = true;
      } else if (!e && inSpan) {
        out += "</span>";
        inSpan = false;
      }
      out += ch;
    }
    if (inSpan) out += "</span>";
    rows.push(out);
  }
  return rows;
}

async function main() {
  console.log(`rendering ${FRAMES} frames at ${COLS}x${ROWS}…`);
  const frames = [];
  for (let i = 0; i < FRAMES; i++) {
    const t = i / FRAMES;
    frames.push(gridToRows(downsample(frameBuffer(t))));
    process.stdout.write(".");
  }
  console.log();
  await fs.mkdir("src/data", { recursive: true });
  await fs.writeFile(
    OUT,
    JSON.stringify({ cols: COLS, rows: ROWS, frameLengthMs: FRAME_MS, frames }),
  );
  console.log(`wrote ${frames.length} frames -> ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
