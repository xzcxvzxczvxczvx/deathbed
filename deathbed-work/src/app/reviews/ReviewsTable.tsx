"use client";

import { useEffect, useMemo, useState } from "react";
import type { Review } from "@/db/schema";

const TABS: { key: string; label: string }[] = [
  { key: "pending",  label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "all",      label: "All" },
];

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex gap-0.5 text-[#fbbf24]" aria-label={`${n} of 5 stars`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} width="13" height="13" viewBox="0 0 24 24" fill={i < n ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
      ))}
    </span>
  );
}

export default function ReviewsTable({ reviews }: { reviews: Review[] }) {
  const [filter, setFilter] = useState<string>("pending");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => ({
    pending:  reviews.filter((r) => !r.approved).length,
    approved: reviews.filter((r) => r.approved).length,
    all:      reviews.length,
  }), [reviews]);

  const filtered = useMemo(() => {
    return reviews.filter((r) => {
      const fOk = filter === "all"
        || (filter === "pending" && !r.approved)
        || (filter === "approved" && r.approved);
      const sOk = !search ||
        r.product.toLowerCase().includes(search.toLowerCase()) ||
        r.body.toLowerCase().includes(search.toLowerCase()) ||
        (r.customerEmail ?? "").toLowerCase().includes(search.toLowerCase());
      return fOk && sOk;
    });
  }, [reviews, filter, search]);

  // Keyboard nav — ↑/↓ moves the highlighted review, Enter toggles approval.
  const [sel, setSel] = useState(-1);
  useEffect(() => { setSel(-1); }, [filter, search]);

  async function setApproved(id: string, approved: boolean) {
    setBusyId(id);
    try {
      const r = await fetch(`/api/reviews/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved }),
      });
      if (r.ok) window.location.reload();
      else alert("Failed to update review");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this review permanently?")) return;
    setBusyId(id);
    try {
      const r = await fetch(`/api/reviews/${id}`, { method: "DELETE" });
      if (r.ok) window.location.reload();
      else alert("Failed to delete review");
    } finally {
      setBusyId(null);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (!filtered.length) return;
      if (e.key === "j") {
        e.preventDefault();
        setSel((i) => Math.min(filtered.length - 1, i < 0 ? 0 : i + 1));
      } else if (e.key === "k") {
        e.preventDefault();
        setSel((i) => Math.max(0, i < 0 ? 0 : i - 1));
      } else if (e.key === "Enter" && sel >= 0 && sel < filtered.length) {
        e.preventDefault();
        const r = filtered[sel];
        setApproved(r.id, !r.approved);
      } else if (e.key === "Escape") {
        setSel(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered, sel]);

  return (
    <>
      <div className="flex flex-wrap gap-1.5 mb-4">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            data-active={filter === t.key}
            className="tab-pill"
          >
            {t.label}
            <span className="tab-count">{counts[t.key as keyof typeof counts]}</span>
          </button>
        ))}
      </div>

      <div className="flex gap-3 mb-5 flex-wrap items-center">
        <label className="search-wrap">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input
            placeholder="Search product, body, or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="search-input"
          />
        </label>
        <span className="text-xs text-[var(--text-dim)] ml-1">
          {filtered.length} {filtered.length === 1 ? "result" : "results"}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="panel p-10 text-center text-[var(--text-dim)]">No reviews in this view.</div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((r, idx) => {
            const focused = idx === sel;
            return (
            <div key={r.id} onMouseEnter={() => setSel(idx)} className={`panel p-4 flex flex-col gap-3 ${focused ? "border-[var(--primary)]/60 shadow-[0_0_0_1px_var(--primary)]/20" : ""}`}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-3 flex-wrap">
                    <Stars n={r.stars} />
                    <span className="text-sm font-bold text-[var(--text)]">{r.product}</span>
                    <span className={`pill ${r.approved ? "pill-green" : "pill-amber"}`}>
                      {r.approved ? "Approved" : "Pending"}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-dim)] flex gap-3 flex-wrap">
                    <span>{new Date(r.createdAt).toLocaleString()}</span>
                    {r.customerEmail && <span className="font-mono">{r.customerEmail}</span>}
                    <span className="font-mono">{r.id.slice(0, 8)}</span>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  {!r.approved && (
                    <button
                      onClick={() => setApproved(r.id, true)}
                      disabled={busyId === r.id}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#4ade80]/10 border border-[#4ade80]/30 text-[#4ade80] hover:bg-[#4ade80]/20 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                  {r.approved && (
                    <button
                      onClick={() => setApproved(r.id, false)}
                      disabled={busyId === r.id}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#fbbf24]/10 border border-[#fbbf24]/30 text-[#fbbf24] hover:bg-[#fbbf24]/20 disabled:opacity-50"
                    >
                      Unapprove
                    </button>
                  )}
                  <button
                    onClick={() => remove(r.id)}
                    disabled={busyId === r.id}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#f87171]/10 border border-[#f87171]/30 text-[#f87171] hover:bg-[#f87171]/20 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
              <p className="text-sm text-[var(--text)] whitespace-pre-wrap leading-relaxed">{r.body}</p>
            </div>
            );
          })}
        </div>
      )}
    </>
  );
}
