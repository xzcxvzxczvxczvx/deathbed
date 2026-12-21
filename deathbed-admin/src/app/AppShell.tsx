"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type NavItem = { href: string; label: string; icon: React.ReactNode; badgeKey?: "inbox" };

const NAV: NavItem[] = [
  {
    href: "/inbox",
    label: "Inbox",
    badgeKey: "inbox",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
    ),
  },
  {
    href: "/orders",
    label: "Orders",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
    ),
  },
  {
    href: "/inventory",
    label: "Inventory",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8 12 2 3 8v8l9 6 9-6V8z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
    ),
  },
  {
    href: "/reviews",
    label: "Reviews",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
    ),
  },
  {
    href: "/work",
    label: "Work",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="7" r="4"/><path d="M5.5 21a8.38 8.38 0 0 1 13 0"/></svg>
    ),
  },
  {
    href: "/payouts",
    label: "Payouts",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/></svg>
    ),
  },
  {
    href: "/coupons",
    label: "Coupons",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4"/><path d="M20 12v4H6a2 2 0 0 0-2 2c0 1.1.9 2 2 2h12v-4"/><path d="M18 12h.01"/></svg>
    ),
  },
  {
    href: "/sheet",
    label: "Sheet",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><path d="M7 16l4-4 4 4 6-6"/></svg>
    ),
  },
];

import {
  EXTRA_SHEETS_EVENT,
  readExtraSheets,
  writeExtraSheets,
  createExtraSheet,
  removeExtraSheet,
  type ExtraSheet,
} from "./sheetWorkspaces";
import StaffAuthGate from "./StaffAuthGate";
import OrderRinger from "./OrderRinger";

export default function AppShell({ children, title }: { children: React.ReactNode; title?: string }) {
  const pathname = usePathname();
  // Track ?ws=… manually instead of via useSearchParams: on statically
  // prerendered routes (/sheet is ○ Static) useSearchParams does not always
  // re-render on client-side router.push, leaving the highlight stuck on the
  // parent entry after creating a new sheet. We sync from window.location
  // on every pathname change and patch history.pushState/replaceState so
  // router.push updates are caught synchronously.
  const [wsParam, setWsParam] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setWsParam(new URLSearchParams(window.location.search).get("ws"));
    read();
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function (...args) { const r = origPush.apply(this, args); read(); return r; };
    history.replaceState = function (...args) { const r = origReplace.apply(this, args); read(); return r; };
    window.addEventListener("popstate", read);
    return () => {
      history.pushState = origPush;
      history.replaceState = origReplace;
      window.removeEventListener("popstate", read);
    };
  }, [pathname]);
  const onSheet = pathname.startsWith("/sheet");
  // Extra Sheet workspaces — user-created, localStorage-only, this device.
  // State is the source of truth; localStorage + custom events sync across
  // components (same tab) and across browser tabs (storage event).
  const [extraSheets, setExtraSheetsState] = useState<ExtraSheet[]>([]);
  useEffect(() => {
    setExtraSheetsState(readExtraSheets());
    const onChange = () => setExtraSheetsState(readExtraSheets());
    window.addEventListener(EXTRA_SHEETS_EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(EXTRA_SHEETS_EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);
  // Inline create flow: + reveals a small input row below the Sheet entry
  // instead of a browser prompt() dialog. New subtabs default to the bare
  // /sheet?ws=<id> URL — the book index lives at /sheet so the user lands on
  // the picker inside their fresh workspace.
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [draftSheet, setDraftSheet] = useState("");
  function commitNewSheet() {
    const name = draftSheet.trim() || "name";
    createExtraSheet(name, "/sheet?ws=__ID__");
    setCreatingSheet(false);
    setDraftSheet("");
  }
  // Inline two-step delete: first click arms the row, second click within
  // 3s removes it. Avoids the jarring native confirm() dialog.
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingDeleteId) return;
    const t = setTimeout(() => setPendingDeleteId(null), 3000);
    return () => clearTimeout(t);
  }, [pendingDeleteId]);
  function removeSheet(id: string) {
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id);
      return;
    }
    setPendingDeleteId(null);
    removeExtraSheet(id);
  }
  const router = useRouter();
  const [inboxCount, setInboxCount] = useState<number | null>(null);

  // Number-key shortcuts: 1..N jump to the matching sidebar entry. Skipped
  // when the user is typing into a field so they can paste keys / search.
  // Warm the route cache for every sidebar destination so number-key
  // jumps don't pay the server-fetch cost on first press.
  useEffect(() => {
    for (const n of NAV) router.prefetch(n.href);
  }, [router]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inField = !!(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable));
      if (inField) return;
      if (e.altKey || e.metaKey) return;
      const idx = parseInt(e.key, 10);
      if (!Number.isFinite(idx) || idx < 1) return;

      // Ctrl+N: jump to subtab N within /sheet. 1 = base sheet, 2..N = extras.
      if (e.ctrlKey) {
        if (!onSheet) return;
        const stops = ["/sheet", ...extraSheets.map((s) => s.href || `/sheet?ws=${encodeURIComponent(s.id)}`)];
        if (idx > stops.length) return;
        e.preventDefault();
        router.push(stops[idx - 1]);
        return;
      }

      // Bare N: jump to top-level nav entry N.
      if (e.shiftKey) return;
      if (idx > NAV.length) return;
      e.preventDefault();
      router.push(NAV[idx - 1].href);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [router, onSheet, extraSheets]);

  // Poll the inbox count every 30s so the badge stays roughly fresh while a
  // worker is on the page. First fetch fires immediately on mount.
  useEffect(() => {
    let alive = true;
    const fetchCount = async () => {
      try {
        const r = await fetch("/api/inbox-count", { cache: "no-store" });
        const j = await r.json();
        if (alive && typeof j?.count === "number") setInboxCount(j.count);
      } catch {}
    };
    fetchCount();
    const id = setInterval(fetchCount, 30000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  return (
    <StaffAuthGate>
    <div className="shell">
      <OrderRinger />
      <aside className="sidebar">
        <div className="sidebar-brand brand-text">o__o</div>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => {
            const active = n.href === "/sheet"
              ? onSheet && !wsParam
              : pathname === n.href || (n.href !== "/" && pathname.startsWith(n.href));
            const badge = n.badgeKey === "inbox" && inboxCount && inboxCount > 0 ? inboxCount : null;
            const isSheet = n.href === "/sheet";
            return (
              <div key={n.href} className="flex flex-col gap-1">
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`sidebar-link${active ? " active" : ""}`}
                >
                  {n.icon}
                  <span>{n.label}</span>
                  {badge !== null && (
                    <span className="sidebar-badge" aria-label={`${badge} unread`}>{badge > 99 ? "99+" : badge}</span>
                  )}
                  {isSheet && (
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCreatingSheet(true); }}
                      title="New sheet workspace"
                      className="ml-auto inline-flex items-center justify-center w-5 h-5 rounded border border-[var(--border)] bg-[var(--bg)] text-[var(--text-dim)] hover:text-[var(--primary)] hover:border-[var(--primary)]/40 text-xs leading-none"
                    >
                      +
                    </button>
                  )}
                </Link>
                {isSheet && creatingSheet && (
                  <div className="sidebar-link" style={{ marginLeft: 16, fontSize: "0.78rem", cursor: "default" }}>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-dim)" }}>↳</span>
                    <input
                      autoFocus
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      name="new-sheet-name"
                      value={draftSheet}
                      onChange={(e) => setDraftSheet(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); commitNewSheet(); }
                        else if (e.key === "Escape") { setCreatingSheet(false); setDraftSheet(""); }
                      }}
                      onBlur={() => {
                        // Blur with no input cancels; blur with input commits.
                        if (!draftSheet.trim()) { setCreatingSheet(false); setDraftSheet(""); return; }
                        commitNewSheet();
                      }}
                      placeholder="name…"
                      className="flex-1 bg-transparent border-none outline-none text-[var(--text)] text-xs"
                    />
                  </div>
                )}
                {isSheet && extraSheets.map((s) => {
                  const href = s.href || `/sheet?ws=${encodeURIComponent(s.id)}`;
                  const wsActive = onSheet && wsParam === s.id;
                  return (
                    <Link
                      key={s.id}
                      href={href}
                      className={`sidebar-link${wsActive ? " active" : ""}`}
                      style={{ marginLeft: 16, fontSize: "0.78rem" }}
                    >
                      <span style={{ fontSize: "0.75rem", color: "var(--text-dim)" }}>↳</span>
                      <span>{s.name}</span>
                      <button
                        type="button"
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); removeSheet(s.id); }}
                        title={pendingDeleteId === s.id ? "Click again to confirm" : "Remove this sheet from sidebar"}
                        className={`ml-auto text-xs leading-none ${
                          pendingDeleteId === s.id
                            ? "px-1.5 py-0.5 rounded border border-[#f87171] text-[#f87171]"
                            : "px-1 text-[var(--text-dim)] hover:text-[#f87171]"
                        }`}
                      >
                        {pendingDeleteId === s.id ? "confirm?" : "×"}
                      </button>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-spacer" />
        <form action="/api/logout" method="POST">
          <button type="submit" className="sidebar-link">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            Logout
          </button>
        </form>
      </aside>
      <main className="main-pane">
        {title && (
          <header className="mb-6 flex items-baseline gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          </header>
        )}
        {children}
      </main>
    </div>
    </StaffAuthGate>
  );
}
