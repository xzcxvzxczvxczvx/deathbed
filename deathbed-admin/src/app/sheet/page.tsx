"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import AppShell from "../AppShell";
import { createExtraSheet } from "../sheetWorkspaces";

const BOOKS = [
  {
    key: "overview",
    title: "Overview",
    blurb: "Daily revenue, status mix, top products, category breakdown.",
    accent: "from-[var(--accent)] to-[var(--primary)]",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><path d="M7 16l4-4 4 4 6-6"/></svg>
    ),
  },
  {
    key: "revenue",
    title: "Revenue",
    blurb: "Per-product prices and pricing model.",
    accent: "from-[#4ade80] to-[#16a34a]",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
    ),
  },
] as const;

export default function SheetIndex() {
  return (
    <Suspense fallback={null}>
      <SheetIndexInner />
    </Suspense>
  );
}

function SheetIndexInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ws = searchParams.get("ws");
  // Preserve the workspace context when drilling into a book so the sidebar
  // subtab keeps its highlight and the book can scope its data to the ws.
  const qs = ws ? `?ws=${encodeURIComponent(ws)}` : "";
  const [sel, setSel] = useState(0);

  // Opening a book from the bare Sheet index spawns a new sidebar subtab
  // named after the book and navigates into it. When the user is already
  // inside a workspace (ws set), we just navigate inside that workspace.
  function openBook(bookKey: string, bookTitle: string) {
    if (ws) {
      router.push(`/sheet/${bookKey}?ws=${encodeURIComponent(ws)}`);
      return;
    }
    const entry = createExtraSheet(bookTitle, `/sheet/${bookKey}?ws=__ID__`);
    router.push(entry.href!);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "j" || e.key === "l") {
        e.preventDefault();
        setSel((i) => Math.min(BOOKS.length - 1, i + 1));
      } else if (e.key === "k" || e.key === "h") {
        e.preventDefault();
        setSel((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        openBook(BOOKS[sel].key, BOOKS[sel].title);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, sel, qs]);

  return (
    <AppShell title="Sheet">
      <p className="text-sm text-[var(--text-muted)] mb-5">
        Pick a book. <span className="text-[var(--text-dim)]">Use ↑↓ + Enter to navigate.</span>
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {BOOKS.map((b, i) => {
          const focused = i === sel;
          return (
            <Link
              key={b.key}
              href={`/sheet/${b.key}${qs}`}
              onClick={(e) => { e.preventDefault(); openBook(b.key, b.title); }}
              onMouseEnter={() => setSel(i)}
              className={`panel p-5 flex flex-col gap-3 transition-colors group ${focused ? "border-[var(--primary)]/60 shadow-[0_0_0_1px_var(--primary)]/30" : "hover:border-[var(--primary)]/40"}`}
            >
              <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${b.accent} inline-flex items-center justify-center text-white shadow-sm`}>
                {b.icon}
              </div>
              <div className="flex flex-col gap-1">
                <h2 className={`text-base font-bold transition-colors ${focused ? "text-[var(--primary)]" : "text-[var(--text)] group-hover:text-[var(--primary)]"}`}>{b.title}</h2>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">{b.blurb}</p>
              </div>
              <span className={`mt-auto text-[10px] uppercase tracking-wider font-bold transition-colors ${focused ? "text-[var(--primary)]" : "text-[var(--text-dim)] group-hover:text-[var(--primary)]"}`}>
                Open →
              </span>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}
