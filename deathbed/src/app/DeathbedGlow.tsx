"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "./cart/CartContext";

type Cat = { id: string; name: string };

const D = ["█████ ", "█    █", "█    █", "█    █", "█    █", "█████ "];
const D_LONG = [
  "█████ ",
  "█    █",
  "█    █",
  "█    █",
  "█    █",
  "█    █",
  "█    █",
  "█    █",
  "█    █",
  "█████ ",
];
const E = ["██████", "█     ", "█████ ", "█     ", "█     ", "██████"];
const A = [" ████ ", "█    █", "█    █", "██████", "█    █", "█    █"];
const T = ["██████", "  ██  ", "  ██  ", "  ██  ", "  ██  ", "  ██  "];
const H = ["█    █", "█    █", "██████", "█    █", "█    █", "█    █"];
const B = ["█████ ", "█    █", "█████ ", "█    █", "█    █", "█████ "];

const LETTERS: { glyph: string[]; offY: string }[] = [
  { glyph: D_LONG, offY: "2.2em" },
  { glyph: E, offY: "1.2em" },
  { glyph: A, offY: "0.4em" },
  { glyph: T, offY: "0" },
  { glyph: H, offY: "0" },
  { glyph: B, offY: "0.4em" },
  { glyph: E, offY: "1.2em" },
  { glyph: D_LONG, offY: "2.2em" },
];

export default function DeathbedGlow({
  categories = [],
}: {
  art?: string;
  categories?: Cat[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { open: openCart } = useCart();
  const openRef = useRef(false);
  const isTouchRef = useRef(false);
  const prev = useRef<{ x: number; y: number; t: number } | null>(null);
  const approachTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const setOpenBoth = (v: boolean) => {
    // On touch devices the popout must always stay open — ignore close requests.
    if (!v && isTouchRef.current) return;
    openRef.current = v;
    setOpen(v);
  };

  useEffect(() => {
    // Touch devices (phones + tablets): popout is ALWAYS open. No toggling.
    const isTouch = typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;
    isTouchRef.current = isTouch;
    if (isTouch) {
      openRef.current = true;
      setOpen(true);
      return;
    }

    const onMove = (e: MouseEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();

      const pad = 8;
      const topInset = r.height * 0.15;
      const inArt =
        e.clientX >= r.left - pad &&
        e.clientX <= r.right + pad &&
        e.clientY >= r.top + topInset &&
        e.clientY <= r.bottom + pad;

      let inMenu = false;
      let mr: DOMRect | null = null;
      const m = menuRef.current;
      if (m) {
        const rect = m.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          mr = rect;
          if (openRef.current) {
            inMenu =
              e.clientX >= rect.left - pad &&
              e.clientX <= rect.right + pad &&
              e.clientY >= rect.top - pad &&
              e.clientY <= rect.bottom + pad;
          }
        }
      }

      // Decide how long to wait before closing once the cursor leaves both
      // the art and the menu: longer if the cursor is moving toward the
      // menu (likely aiming to click), shorter for an idle drift-off.
      let outsideDelay = 0;
      if (openRef.current && !inArt && !inMenu && mr) {
        outsideDelay = 280; // baseline grace so quick brush-offs don't snap shut
        const p = prev.current;
        if (p) {
          const vx = e.clientX - p.x;
          const vy = e.clientY - p.y;
          const speed2 = vx * vx + vy * vy;
          if (speed2 > 4) {
            const tx = (mr.left + mr.right) / 2 - e.clientX;
            const ty = (mr.top + mr.bottom) / 2 - e.clientY;
            const dot = vx * tx + vy * ty;
            const cos = dot / (Math.sqrt(speed2) * Math.sqrt(tx * tx + ty * ty) || 1);
            if (cos > 0.5) outsideDelay = 900; // moving toward the menu
          }
        }
      }

      prev.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };

      if (inArt || inMenu) {
        if (approachTimer.current) { clearTimeout(approachTimer.current); approachTimer.current = null; }
        setOpenBoth(true);
      } else if (openRef.current) {
        if (!approachTimer.current) {
          approachTimer.current = setTimeout(() => {
            approachTimer.current = null;
            // Re-check final cursor position — if it drifted back onto
            // the menu/art during the grace window, leave the popout open.
            const lp = prev.current;
            if (!lp) { setOpenBoth(false); return; }
            const lel = menuRef.current;
            const lmr = lel?.getBoundingClientRect();
            const inM = !!lmr && lp.x >= lmr.left - pad && lp.x <= lmr.right + pad && lp.y >= lmr.top - pad && lp.y <= lmr.bottom + pad;
            const lr = ref.current?.getBoundingClientRect();
            const inA = !!lr && lp.x >= lr.left - pad && lp.x <= lr.right + pad && lp.y >= lr.top + lr.height * 0.15 && lp.y <= lr.bottom + pad;
            if (!inM && !inA) setOpenBoth(false);
          }, outsideDelay);
        }
      }
    };
    const onLeave = () => {
      if (approachTimer.current) { clearTimeout(approachTimer.current); approachTimer.current = null; }
      setOpenBoth(false);
    };
    window.addEventListener("mousemove", onMove);
    document.addEventListener("mouseleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, []);

  return (
    <div
      className="relative inline-block"
      style={{ pointerEvents: "auto" }}
    >
      <div ref={ref} className="tui-arch-row" aria-label="deathbed">
        {LETTERS.map((l, i) => (
          <pre
            key={i}
            className="tui-banner tui-banner-glyph tui-arch-letter"
            style={{ transform: `translateY(${l.offY})` }}
          >
            {l.glyph.join("\n")}
          </pre>
        ))}
      </div>

      <div
        ref={menuRef}
        aria-hidden={!open}
        className={`shop-popout${open ? " open" : ""}`}
      >
        <a href="/#products" className="shop-popout-btn" onClick={(e) => { setOpenBoth(false); if (window.location.pathname === "/") { e.preventDefault(); document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" }); } }}>shop</a>
        <button
          type="button"
          onClick={() => { setOpenBoth(false); openCart(); }}
          className="shop-popout-btn"
        >
          cart
        </button>
        <a href="#reviews" className="shop-popout-btn" onClick={() => setOpenBoth(false)}>reviews</a>
        <a href="#faq" className="shop-popout-btn" onClick={() => setOpenBoth(false)}>faq</a>
        <a href="#features" className="shop-popout-btn" onClick={() => setOpenBoth(false)}>features</a>
      </div>

      {/* Socials popout — appears UNDER the DEATHBED logo. Hover-triggered on
          desktop (shares the same hover state as the menu above), permanently
          shown in red on touch devices. */}
      <div
        aria-hidden={!open}
        className={`socials-popout${open ? " open" : ""}`}
      >
        <a
          href="https://discord.gg/deathbed"
          target="_blank"
          rel="noopener"
          aria-label="Join our Discord"
          className="socials-icon"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.249a18.36 18.36 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.249.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.974 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
          </svg>
        </a>
        <a
          href="https://t.me/deathbedgateway"
          target="_blank"
          rel="noopener"
          aria-label="Telegram"
          className="socials-icon socials-icon-tele"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
          </svg>
        </a>
      </div>
    </div>
  );
}
