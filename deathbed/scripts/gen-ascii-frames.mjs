#!/usr/bin/env node
// Image sequence -> density-ramp ASCII frames JSON.
//
// Usage:
//   node scripts/gen-ascii-frames.mjs [inputDir] [outputJson]
//
// Env:
//   COLS=80          target grid columns
//   ROWS=30          target grid rows
//   FRAME_MS=50      ms per frame (20 fps default)
//   INVERT=1         invert brightness (light bg -> dark glyphs)
//   GAMMA=1.2        brightness gamma curve
//   THRESHOLD=0.06   pixels darker than this become background (space)
//
// Drop a numbered PNG sequence (frame_001.png, frame_002.png, ...) into
// assets/gizmo/ and run:  npm run gen:ascii
// Outline cells (non-bg adjacent to bg) get wrapped in <span class="b">
// so the renderer can give them a dim halo color.

import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";

const RAMP = " ·~+=oxz*%$@"; // dark -> bright; index 0 = space
const INPUT_DIR = process.argv[2] || "assets/gizmo";
const OUT = process.argv[3] || "src/data/asciiFrames.json";
const COLS = parseInt(process.env.COLS || "80", 10);
const ROWS = parseInt(process.env.ROWS || "30", 10);
const FRAME_MS = parseInt(process.env.FRAME_MS || "50", 10);
const INVERT = process.env.INVERT === "1";
const GAMMA = parseFloat(process.env.GAMMA || "1.2");
const THRESHOLD = parseFloat(process.env.THRESHOLD || "0.06");

async function listFrames() {
  let entries;
  try {
    entries = await fs.readdir(INPUT_DIR);
  } catch {
    console.error(`Input directory not found: ${INPUT_DIR}`);
    console.error(`Create it and drop a numbered PNG/JPG sequence inside.`);
    process.exit(1);
  }
  const files = entries
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
    .sort();
  if (!files.length) {
    console.error(`No image files in ${INPUT_DIR}`);
    process.exit(1);
  }
  return files.map((f) => path.join(INPUT_DIR, f));
}

async function imageToIndexGrid(file) {
  // Pre-stretch horizontally 2x to cancel monospace cell aspect (cells are
  // ~twice as tall as they are wide), then fit-contain into COLS x ROWS.
  const meta = await sharp(file).metadata();
  const w0 = meta.width || COLS;
  const h0 = meta.height || ROWS;
  const buf = await sharp(file)
    .resize(w0 * 2, h0, { fit: "fill" })
    .resize({
      width: COLS,
      height: ROWS,
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 1 },
    })
    .grayscale()
    .raw()
    .toBuffer();

  const grid = [];
  for (let y = 0; y < ROWS; y++) {
    const row = new Array(COLS);
    for (let x = 0; x < COLS; x++) {
      let v = buf[y * COLS + x] / 255;
      if (INVERT) v = 1 - v;
      v = Math.pow(v, GAMMA);
      if (v < THRESHOLD) {
        row[x] = 0;
      } else {
        const idx = Math.min(
          RAMP.length - 1,
          Math.max(1, Math.round(v * (RAMP.length - 1))),
        );
        row[x] = idx;
      }
    }
    grid.push(row);
  }
  return grid;
}

function gridToRows(grid) {
  const h = grid.length;
  const w = grid[0].length;
  // outline mask: non-space cell with at least one space 8-neighbor
  const outline = Array.from({ length: h }, () => new Array(w).fill(false));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] === 0) continue;
      outer: for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dy && !dx) continue;
          const ny = y + dy;
          const nx = x + dx;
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
      const isEdge = outline[y][x];
      if (isEdge && !inSpan) {
        out += '<span class="b">';
        inSpan = true;
      } else if (!isEdge && inSpan) {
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
  const files = await listFrames();
  console.log(
    `processing ${files.length} frame(s) at ${COLS}x${ROWS}, ${1000 / FRAME_MS}fps`,
  );
  const frames = [];
  for (const f of files) {
    const grid = await imageToIndexGrid(f);
    frames.push(gridToRows(grid));
    process.stdout.write(".");
  }
  console.log();
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(
    OUT,
    JSON.stringify({
      cols: COLS,
      rows: ROWS,
      frameLengthMs: FRAME_MS,
      frames,
    }),
  );
  console.log(`wrote ${frames.length} frame(s) -> ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
