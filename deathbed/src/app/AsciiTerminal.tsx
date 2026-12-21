"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

type Props = {
  frames: string[][];
  cols: number;
  rows: number;
  frameLengthMs?: number;
  title?: string;
  className?: string;
};

const KONAMI = [
  "arrowup", "arrowup", "arrowdown", "arrowdown",
  "arrowleft", "arrowright", "arrowleft", "arrowright",
  "b", "a",
];

class FrameTimer {
  private raf: number | null = null;
  private last = -1;
  private frameTime: number;
  constructor(private cb: () => void, fps: number) {
    this.frameTime = 1000 / fps;
  }
  get fps() { return 1000 / this.frameTime; }
  setFps(fps: number) { this.frameTime = 1000 / fps; }
  start() {
    if (this.raf != null) return;
    const tick = (t: number) => {
      if (this.last < 0) this.last = t;
      let elapsed = t - this.last;
      while (elapsed >= this.frameTime) {
        this.cb();
        elapsed -= this.frameTime;
        this.last += this.frameTime;
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  pause() {
    if (this.raf == null) return;
    cancelAnimationFrame(this.raf);
    this.raf = null;
    this.last = -1;
  }
}

export default function AsciiTerminal({
  frames,
  cols,
  rows,
  frameLengthMs = 50,
  title = "deathbed",
  className,
}: Props) {
  const [i, setI] = useState(0);
  const timerRef = useRef<FrameTimer | null>(null);

  useEffect(() => {
    if (!frames.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const baseFps = 1000 / frameLengthMs;
    const t = new FrameTimer(
      () => setI((x) => (x + 1) % frames.length),
      baseFps,
    );
    timerRef.current = t;

    const onFocus = () => t.start();
    const onBlur = () => t.pause();
    const keys: string[] = [];
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (KONAMI[keys.length] === k) keys.push(k);
      else keys.length = 0;
      if (keys.length === KONAMI.length) {
        t.setFps(Math.abs(t.fps - baseFps) < 0.01 ? 240 : baseFps);
        keys.length = 0;
      }
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    window.addEventListener("keyup", onKey);
    if (document.visibilityState === "visible") t.start();
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keyup", onKey);
      t.pause();
    };
  }, [frames, frameLengthMs]);

  if (!frames.length) return null;
  const lines = frames[i] || frames[0];

  return (
    <div
      className={`ascii-term ascii-term-bare ${className || ""}`}
      style={{ "--cols": cols, "--rows": rows } as CSSProperties}
      aria-label={title}
    >
      <div className="ascii-term-body" aria-hidden="true">
        {lines.map((row, k) => (
          <div
            key={k}
            dangerouslySetInnerHTML={{ __html: row.length ? row : "&nbsp;" }}
          />
        ))}
      </div>
    </div>
  );
}
