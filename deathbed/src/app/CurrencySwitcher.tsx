"use client";

import { useEffect, useRef, useState } from "react";
import { CURRENCIES, useCurrency } from "./CurrencyContext";

export default function CurrencySwitcher() {
  const { code, set, current } = useCurrency();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="fixed bottom-6 right-6 z-50">
      {open && (
        <div className="absolute bottom-full right-0 mb-2 max-h-[60vh] w-[160px] overflow-y-auto rounded-xl bg-[var(--bg-2)] border border-[var(--border-2)] shadow-2xl py-1">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              onClick={() => { set(c.code); setOpen(false); }}
              className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between gap-3 hover:bg-white/5 cursor-pointer font-mono ${
                c.code === code ? "bg-[rgb(46_119_176/0.18)] text-[var(--primary)]" : "text-[var(--text)]"
              }`}
            >
              <span className="font-bold">{c.code}</span>
              <span className="text-[var(--text-muted)]">{c.symbol}</span>
            </button>
          ))}
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Change currency"
        className="px-3 py-2 rounded-full bg-[rgb(19_23_31/0.85)] backdrop-blur border border-[var(--border-2)] text-[var(--text)] hover:border-[rgb(152_200_237/0.4)] text-sm font-semibold inline-flex items-center gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.4)] cursor-pointer"
      >
        <span className="text-[var(--text-muted)]">{current.symbol}</span>
        {code}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
    </div>
  );
}
