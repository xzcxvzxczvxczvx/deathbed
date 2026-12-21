"use client";

import DeathbedArt from "./DeathbedArt";

// Abstract "deathbed nebula" background — pure CSS layers, no terminal text.
// Built from multiple radial gradient stops + a subtle grid + particles, all
// composited behind the DEATHBED arch.
export default function HeroSnapshot() {
  return (
    <div className="hero-snap">
      <div className="hero-snap-bg" aria-hidden="true" />
      <div className="hero-snap-grid" aria-hidden="true" />
      <div className="hero-snap-particles" aria-hidden="true" />
      <div className="hero-snap-scanline" aria-hidden="true" />
      <div className="hero-snap-banner">
        <DeathbedArt />
      </div>
    </div>
  );
}
