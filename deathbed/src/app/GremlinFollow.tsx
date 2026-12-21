"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import PacmanGame from "./PacmanGame";

// Same canvas / constants as the original gen-gremlin.mjs that produced
// the sprite you liked. Body + hand ellipses removed — everything else is
// identical so the head reads exactly like the original.
// 2× the resolution of the original sprite so the head is made of more,
// smaller glyphs — same shape, finer detail.
const COLS = 140;
const ROWS = 24;
const EMIT_X0 = 36;
const EMIT_X1 = 104;
const EMIT_COLS = EMIT_X1 - EMIT_X0;
const SUPER_X = 3;
const SUPER_Y = 2;
const PX_W = COLS * SUPER_X;
const FULL_ROWS = 56;
const PX_H = FULL_ROWS * SUPER_Y;

// reusable buffers — avoid per-frame allocations / GC pressure
const PIXEL_BUF = new Float32Array(PX_W * PX_H);
const GRID = new Uint8Array(ROWS * EMIT_COLS);
const OUTLINE = new Uint8Array(ROWS * EMIT_COLS);
const RAMP = " ·~+=oxz*%$@";
const TAU = Math.PI * 2;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
function hash(x: number, y: number) {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return h - Math.floor(h);
}
function noise2(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const v00 = hash(xi, yi), v10 = hash(xi + 1, yi);
  const v01 = hash(xi, yi + 1), v11 = hash(xi + 1, yi + 1);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(v00, v10, u), lerp(v01, v11, u), v);
}
// axis-aligned (rot = 0) — head, eyes, pupils, mouth
function ellipseFieldAxis(
  dx: number, dy: number,
  rx: number, ry: number,
  softness: number,
) {
  const lx = dx / rx;
  const ly = dy / ry;
  const d = Math.sqrt(lx * lx + ly * ly);
  return 1 - smoothstep(1 - softness, 1 + softness, d);
}
// rotated — cos/sin precomputed per shape (for ears)
function ellipseFieldRot(
  dx: number, dy: number,
  rx: number, ry: number,
  cs: number, sn: number,
  softness: number,
) {
  const lx = (dx * cs + dy * sn) / rx;
  const ly = (-dx * sn + dy * cs) / ry;
  const d = Math.sqrt(lx * lx + ly * ly);
  return 1 - smoothstep(1 - softness, 1 + softness, d);
}

function renderFrame(t: number, gx: number, gy: number): string {
  const buf = PIXEL_BUF;
  buf.fill(0);

  // identical to the original sprite's head section ----
  const headBob = Math.sin(t * TAU) * (PX_H * 0.012);
  const earTwL = Math.sin(t * TAU * 2 + 0.3) * 0.12;
  const earTwR = -Math.sin(t * TAU * 2 + 1.1) * 0.12;

  const bp = (t - 0.58) / 0.08;
  const blink = bp >= 0 && bp <= 1 ? 1 - Math.abs(2 * bp - 1) : 0;
  const eyeOpen = 1 - blink;

  const cx = PX_W * 0.5;
  const headY = PX_H * 0.38 + headBob;
  const headRx = PX_W * 0.17;
  const headRy = PX_H * 0.21;

  const earBaseL = { x: cx - PX_W * 0.13, y: headY - PX_H * 0.05 };
  const earBaseR = { x: cx + PX_W * 0.13, y: headY - PX_H * 0.05 };
  const earRx = PX_W * 0.035;
  const earRy = PX_H * 0.20;
  const earRotL = -0.6 + earTwL;
  const earRotR = 0.6 + earTwR;
  const csEarL = Math.cos(earRotL);
  const snEarL = Math.sin(earRotL);
  const csEarR = Math.cos(earRotR);
  const snEarR = Math.sin(earRotR);
  const ecLx = earBaseL.x + snEarL * earRy * 0.55;
  const ecLy = earBaseL.y - csEarL * earRy * 0.55;
  const ecRx = earBaseR.x + snEarR * earRy * 0.55;
  const ecRy = earBaseR.y - csEarR * earRy * 0.55;

  // eyes — same as original
  const eyeOffX = PX_W * 0.062;
  const eyeY = headY + PX_H * 0.01;
  const eyeRx = PX_W * 0.028;
  const eyeRyOpen = PX_H * 0.045;
  const eyeRy = eyeRyOpen * eyeOpen + PX_H * 0.004;

  // pupil cursor shift
  const pupilDx = gx * eyeRx * 0.55;
  const pupilDy = gy * eyeRy * 0.45;

  const noseY = headY + PX_H * 0.07;

  // pre-compute fixed shape parameters
  const eyeLcx = cx - eyeOffX;
  const eyeRcx = cx + eyeOffX;
  const eyeSocketRx = eyeRx * 1.25;
  const eyeSocketRy = eyeRy * 1.15;
  const pupLcx = eyeLcx + pupilDx;
  const pupRcx = eyeRcx + pupilDx;
  const pupCy = eyeY + pupilDy;
  const pupRx = eyeRx * 0.45;
  const pupRy = eyeRy * 0.45;
  const mouthRx = PX_W * 0.022;
  const mouthRy = PX_H * 0.006;
  const eyesVisible = eyeOpen > 0.4;
  const noiseGain = 0.22;
  const noiseBase = 0.78;
  const tNoise = t * 0.8;

  for (let y = 0; y < PX_H; y++) {
    for (let x = 0; x < PX_W; x++) {
      // body: head + 2 ears (max-blend)
      let v = ellipseFieldAxis(x - cx, y - headY, headRx, headRy, 0.18);
      const eL_v = ellipseFieldRot(x - ecLx, y - ecLy, earRx, earRy, csEarL, snEarL, 0.26);
      if (eL_v > v) v = eL_v;
      const eR_v = ellipseFieldRot(x - ecRx, y - ecRy, earRx, earRy, csEarR, snEarR, 0.26);
      if (eR_v > v) v = eR_v;

      // fuzzy fur
      if (v > 0.15) {
        const n = noise2(x * 0.45 + tNoise, y * 0.45);
        v *= noiseBase + noiseGain * n;
      }

      // eye sockets — carve
      const eL = ellipseFieldAxis(x - eyeLcx, y - eyeY, eyeSocketRx, eyeSocketRy, 0.18);
      const eR = ellipseFieldAxis(x - eyeRcx, y - eyeY, eyeSocketRx, eyeSocketRy, 0.18);
      v -= (eL + eR) * 0.95;

      // pupils
      if (eyesVisible) {
        const pL = ellipseFieldAxis(x - pupLcx, y - pupCy, pupRx, pupRy, 0.45);
        const pR = ellipseFieldAxis(x - pupRcx, y - pupCy, pupRx, pupRy, 0.45);
        v += (pL + pR) * 0.7 * eyeOpen;
      }

      // mouth
      const m = ellipseFieldAxis(x - cx, y - noseY, mouthRx, mouthRy, 0.4);
      v -= m * 0.8;

      buf[y * PX_W + x] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
  }

  // downsample into reusable GRID buffer
  const invSamples = 1 / (SUPER_X * SUPER_Y);
  const rampMax = RAMP.length - 1;
  for (let cy = 0; cy < ROWS; cy++) {
    const rowBase = cy * EMIT_COLS;
    const pyBase = cy * SUPER_Y;
    for (let cxLocal = 0; cxLocal < EMIT_COLS; cxLocal++) {
      const cxg = cxLocal + EMIT_X0;
      let acc = 0;
      for (let sy = 0; sy < SUPER_Y; sy++) {
        const rowOff = (pyBase + sy) * PX_W;
        const pxBase = cxg * SUPER_X;
        for (let sx = 0; sx < SUPER_X; sx++) {
          acc += buf[rowOff + pxBase + sx];
        }
      }
      const vv = acc * invSamples;
      GRID[rowBase + cxLocal] =
        vv < 0.07
          ? 0
          : Math.min(rampMax, Math.max(1, Math.round(Math.pow(vv, 0.82) * rampMax)));
    }
  }

  // outline mask — reuse buffer
  OUTLINE.fill(0);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < EMIT_COLS; x++) {
      const i = y * EMIT_COLS + x;
      if (GRID[i] === 0) continue;
      outer: for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dy && !dx) continue;
          const ny = y + dy, nx = x + dx;
          if (ny < 0 || nx < 0 || ny >= ROWS || nx >= EMIT_COLS) continue;
          if (GRID[ny * EMIT_COLS + nx] === 0) {
            OUTLINE[i] = 1;
            break outer;
          }
        }
      }
    }
  }

  // build HTML — array push then join (faster than += for long strings)
  const parts: string[] = [];
  for (let y = 0; y < ROWS; y++) {
    let inSpan = false;
    for (let x = 0; x < EMIT_COLS; x++) {
      const i = y * EMIT_COLS + x;
      const ch = RAMP[GRID[i]];
      const e = OUTLINE[i] === 1;
      if (e && !inSpan) { parts.push('<span class="b">'); inSpan = true; }
      else if (!e && inSpan) { parts.push("</span>"); inSpan = false; }
      parts.push(ch);
    }
    if (inSpan) parts.push("</span>");
    if (y < ROWS - 1) parts.push("\n");
  }
  return parts.join("");
}

export const INITIAL_HTML = renderFrame(0, 0, 0);
export const GREMLIN_COLS = EMIT_COLS;
export const GREMLIN_ROWS = ROWS;

export default function GremlinFollow({ title = "deathbed" }: { title?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gameWrapRef = useRef<HTMLDivElement>(null);
  const [gameOpen, setGameOpen] = useState(false);

  useEffect(() => {
    if (!gameOpen) return;
    requestAnimationFrame(() => {
      gameWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [gameOpen]);

  useEffect(() => {
    if (gameOpen) document.body.classList.add("game-active");
    else document.body.classList.remove("game-active");
    return () => { document.body.classList.remove("game-active"); };
  }, [gameOpen]);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cursor = { x: 0, y: 0 };
    const smooth = { x: 0, y: 0 };

    const onMove = (e: MouseEvent) => {
      const el = hostRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cxp = r.left + r.width / 2;
      const cyp = r.top + r.height * 0.4;
      const dx = (e.clientX - cxp) / Math.max(r.width * 0.75, 1);
      const dy = (e.clientY - cyp) / Math.max(r.height * 0.75, 1);
      const mag = Math.hypot(dx, dy);
      const k = mag > 1 ? 1 / mag : 1;
      cursor.x = dx * k;
      cursor.y = dy * k;

      const pre = preRef.current;
      if (pre) {
        const pr = pre.getBoundingClientRect();
        const col = Math.floor(((e.clientX - pr.left) / pr.width) * EMIT_COLS);
        const row = Math.floor(((e.clientY - pr.top) / pr.height) * ROWS);
        const inside =
          col >= 0 && col < EMIT_COLS && row >= 0 && row < ROWS &&
          GRID[row * EMIT_COLS + col] !== 0;
        el.style.cursor = inside ? "pointer" : "default";
      }

    };
    window.addEventListener("mousemove", onMove);

    let raf = 0;
    const t0 = performance.now();
    let lastTime = -1;
    const LOOP_MS = 1800;

    const tick = (now: number) => {
      if (lastTime < 0) lastTime = now;
      const dt = Math.min(50, now - lastTime) / 1000;
      lastTime = now;
      const k = 1 - Math.exp(-dt * 9);
      smooth.x += (cursor.x - smooth.x) * k;
      smooth.y += (cursor.y - smooth.y) * k;
      const t = (((now - t0) / LOOP_MS) % 1 + 1) % 1;
      if (preRef.current) {
        preRef.current.innerHTML = renderFrame(t, smooth.x, smooth.y);
      }
      raf = requestAnimationFrame(tick);
    };

    if (!reduce) raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

  if (gameOpen) {
    return (
      <div ref={gameWrapRef}>
        <PacmanGame onClose={() => setGameOpen(false)} />
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className="gremlin-head"
      style={{ "--cols": EMIT_COLS, "--rows": ROWS } as CSSProperties}
      aria-label={title}
      role="button"
      tabIndex={0}
      onClick={(e) => {
        const pre = preRef.current;
        if (!pre) return;
        const r = pre.getBoundingClientRect();
        const col = Math.floor(((e.clientX - r.left) / r.width) * EMIT_COLS);
        const row = Math.floor(((e.clientY - r.top) / r.height) * ROWS);
        if (col < 0 || col >= EMIT_COLS || row < 0 || row >= ROWS) return;
        if (GRID[row * EMIT_COLS + col] === 0) return;
        setGameOpen(true);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setGameOpen(true);
        }
      }}
    >
      <pre
        ref={preRef}
        className="ascii-term-body"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: INITIAL_HTML }}
      />
    </div>
  );
}
