// One-off generator for the notification ringtones bundled with deathbed-admin
// and deathbed-work. Produces small, seamlessly-loopable mono WAV files so the
// order-ringer has working presets without shipping opaque binaries we can't
// inspect. Run: node scripts/gen-ringtones.mjs
//
// WAV (PCM) is used over MP3 deliberately: it encodes losslessly with a few
// lines of math (no encoder dependency) and every browser plays it in <audio>.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const SR = 44100; // sample rate

// Build a 16-bit PCM mono WAV Buffer from an array of float samples [-1, 1].
function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE((s < 0 ? s * 0x8000 : s * 0x7fff) | 0, i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

// Total length in seconds -> sample count.
const dur = (s) => Math.floor(SR * s);

// Smooth per-tone envelope so loop seams don't click: short attack, gentle
// exponential decay, short release back to zero at the very end.
function envelope(i, n, attack = 0.01, release = 0.02) {
  const t = i / SR;
  const total = n / SR;
  const a = Math.min(1, t / attack);
  const r = Math.min(1, (total - t) / release);
  return Math.max(0, Math.min(a, r));
}

// "ring" — a classic two-tone telephone burst (warble) then silence, ~2s loop.
function ring() {
  const n = dur(2);
  const out = new Float32Array(n);
  const onFor = dur(1.0); // ring 1s, rest 1s
  for (let i = 0; i < n; i++) {
    if (i >= onFor) continue;
    // 20 Hz warble between 440/480 Hz like a North American ringback.
    const warble = Math.sin(2 * Math.PI * 20 * (i / SR)) > 0 ? 440 : 480;
    out[i] = Math.sin(2 * Math.PI * warble * (i / SR)) * 0.4 * envelope(i, onFor);
  }
  return out;
}

// "chime" — a pleasant ascending 3-note arpeggio (C5-E5-G5), ~1.5s loop.
function chime() {
  const notes = [523.25, 659.25, 783.99];
  const noteLen = dur(0.28);
  const gap = dur(0.06);
  const tail = dur(0.4);
  const n = notes.length * (noteLen + gap) + tail;
  const out = new Float32Array(n);
  notes.forEach((f, k) => {
    const start = k * (noteLen + gap);
    for (let i = 0; i < noteLen; i++) {
      const idx = start + i;
      // add a soft octave overtone for a bell-ish timbre
      const base = Math.sin(2 * Math.PI * f * (i / SR));
      const over = Math.sin(2 * Math.PI * f * 2 * (i / SR)) * 0.25;
      out[idx] = (base + over) * 0.35 * envelope(i, noteLen, 0.005, 0.12);
    }
  });
  return out;
}

// "alarm" — an urgent fast beep-beep-beep at 880 Hz, ~1s loop.
function alarm() {
  const n = dur(1);
  const out = new Float32Array(n);
  const beep = dur(0.12);
  const period = dur(0.24);
  for (let i = 0; i < n; i++) {
    const phase = i % period;
    if (phase >= beep) continue;
    out[i] = Math.sin(2 * Math.PI * 880 * (i / SR)) * 0.4 * envelope(phase, beep, 0.005, 0.02);
  }
  return out;
}

const tones = { "ring.wav": ring(), "chime.wav": chime(), "alarm.wav": alarm() };

const targets = process.argv.slice(2);
if (targets.length === 0) {
  console.error("usage: node gen-ringtones.mjs <public-sounds-dir> [more dirs...]");
  process.exit(1);
}
for (const dir of targets) {
  mkdirSync(dir, { recursive: true });
  for (const [name, samples] of Object.entries(tones)) {
    const buf = wav(samples);
    writeFileSync(join(dir, name), buf);
    console.log(`wrote ${join(dir, name)} (${buf.length} bytes)`);
  }
}
