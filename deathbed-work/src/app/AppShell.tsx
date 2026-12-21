"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import StaffAuthGate from "./StaffAuthGate";
import OrderRinger from "./OrderRinger";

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
    href: "/reviews",
    label: "Reviews",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
    ),
  },
];

export default function AppShell({ children, title }: { children: React.ReactNode; title?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [inboxCount, setInboxCount] = useState<number | null>(null);

  useEffect(() => {
    for (const n of NAV) router.prefetch(n.href);
  }, [router]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const idx = parseInt(e.key, 10);
      if (!Number.isFinite(idx) || idx < 1 || idx > NAV.length) return;
      e.preventDefault();
      router.push(NAV[idx - 1].href);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [router]);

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
        <div className="sidebar-brand brand-text">fejoifojfwff</div>
        <nav className="flex flex-col gap-1">
          {NAV.map((n, i) => {
            const active = pathname === n.href || (n.href !== "/" && pathname.startsWith(n.href));
            const badge = n.badgeKey === "inbox" && inboxCount && inboxCount > 0 ? inboxCount : null;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`sidebar-link${active ? " active" : ""}`}
              >
                {n.icon}
                <span>{n.label}</span>
                {badge !== null && (
                  <span className="sidebar-badge" aria-label={`${badge} unread`}>{badge > 99 ? "99+" : badge}</span>
                )}
              </Link>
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
