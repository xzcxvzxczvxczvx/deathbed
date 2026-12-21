"use client";

import { useEffect, useState } from "react";

// Original fuzzy little gremlin — cycles through poses on a twitchy schedule
const FRAMES = [
  "   ,~~~~~,\n  ( o   o )\n   \\  ww  /\n    `~~~'\n    /| |\\\n   d | | b",
  "   ,~~~~~,\n  ( ^   ^ )\n   \\  ww  /\n    `~~~'\n    /| |\\\n   d | | b",
  "   ,~~~~~,\n  ( o   o )\n   \\ WWWW /\n    `~~~'\n    /| |\\\n   d | | b",
  "   ,~~~~~,\n  ( -   - )\n   \\  ww  /\n    `~~~'\n    /| |\\\n   d | | b",
  "   ,~~~~~,\n  ( o>  o>)\n   \\  ~~  /\n    `~~~'\n    /| |\\\n   d | | b",
  "   ,~~~~~,\n  (<o  <o )\n   \\  ~~  /\n    `~~~'\n    /| |\\\n   d | | b",
];

// Twitchy timing — sometimes a quick blink, sometimes a long pause
const HOLDS = [1100, 140, 380, 1700, 220, 900];

export default function Gremlin() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setI((x) => (x + 1) % FRAMES.length), HOLDS[i]);
    return () => clearTimeout(id);
  }, [i]);

  return (
    <pre className="ascii-gremlin" aria-hidden="true">{FRAMES[i]}</pre>
  );
}
