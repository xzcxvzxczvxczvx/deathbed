"use client";

import { useEffect, useRef, useState } from "react";
import CartButton from "./cart/CartButton";
import DeathbedArt from "./shop/DeathbedArt";

function smoothJump(id: string) {
  return (e: React.MouseEvent) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
}

export default function StickyBrand() {
  const [visible, setVisible] = useState(false);
  const [socialsOpen, setSocialsOpen] = useState(false);
  const logoRef = useRef<HTMLAnchorElement>(null);
  const socialsRef = useRef<HTMLDivElement>(null);
  const approachTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > window.innerHeight * 0.55);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Vector-math hover: keep socials open if mouse is moving TOWARD them.
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const logo = logoRef.current;
      const socials = socialsRef.current;
      if (!logo) return;
      const pad = 6;
      const lr = logo.getBoundingClientRect();
      const sr = socials?.getBoundingClientRect();

      const inLogo =
        e.clientX >= lr.left - pad && e.clientX <= lr.right + pad &&
        e.clientY >= lr.top - pad && e.clientY <= lr.bottom + pad;
      const inSocials = !!sr &&
        e.clientX >= sr.left - pad && e.clientX <= sr.right + pad &&
        e.clientY >= sr.top - pad && e.clientY <= sr.bottom + pad;

      if (inLogo || inSocials) {
        if (approachTimerRef.current) { clearTimeout(approachTimerRef.current); approachTimerRef.current = null; }
        setSocialsOpen(true);
      } else if (socialsOpen && sr) {
        // Check vector: are we moving toward the socials box?
        const prev = prevPosRef.current;
        if (prev) {
          const vx = e.clientX - prev.x;
          const vy = e.clientY - prev.y;
          const speed2 = vx * vx + vy * vy;
          if (speed2 > 4) {
            const tx = (sr.left + sr.right) / 2 - e.clientX;
            const ty = (sr.top + sr.bottom) / 2 - e.clientY;
            const cos = (vx * tx + vy * ty) / (Math.sqrt(speed2) * Math.sqrt(tx * tx + ty * ty) || 1);
            if (cos > 0.5) {
              if (approachTimerRef.current) clearTimeout(approachTimerRef.current);
              approachTimerRef.current = setTimeout(() => {
                approachTimerRef.current = null;
                setSocialsOpen(false);
              }, 900);
              prevPosRef.current = { x: e.clientX, y: e.clientY };
              return;
            }
          }
        }
        setSocialsOpen(false);
      }
      prevPosRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, [socialsOpen]);

  return (
    <div
      className={`sticky-nav-wrap${visible ? " visible" : ""}`}
      aria-hidden={!visible}
    >
      <div className="flex justify-center px-4 pt-3">
        <nav className="navbar navbar-compact">
          <div className="nav-inner-compact">
            <a href="/#products" className="nav-link" onClick={(e) => { if (window.location.pathname === "/") { e.preventDefault(); document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }); } }}>Shop</a>
            <CartButton />
            <a href="#reviews" className="nav-link" onClick={smoothJump("reviews")}>Reviews</a>
            <a href="#faq" className="nav-link" onClick={smoothJump("faq")}>FAQ</a>
            <a href="#features" className="nav-link" onClick={smoothJump("features")}>Features</a>
            <div className="nav-brand-wrap">
              <a
                ref={logoRef}
                href="#top"
                className="nav-brand-ascii"
                aria-label="deathbed — back to top"
                onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              >
                <DeathbedArt />
              </a>
              <div
                ref={socialsRef}
                className={`nav-socials${socialsOpen ? " open" : ""}`}
                aria-hidden={!socialsOpen}
              >
                <a href="https://discord.gg/deathbed" target="_blank" rel="noopener" aria-label="Discord" className="socials-icon socials-icon-inline">
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.249a18.36 18.36 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.249.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.974 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                  </svg>
                </a>
                <a href="https://t.me/deathbedgateway" target="_blank" rel="noopener" aria-label="Telegram" className="socials-icon socials-icon-tele socials-icon-inline">
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </nav>
      </div>
    </div>
  );
}
