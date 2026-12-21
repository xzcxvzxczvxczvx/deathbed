"use client";

import { useEffect, useState } from "react";
import type { Order, OrderLine } from "@/db/schema";

type EnrichedLine = OrderLine & { instructions?: string | null };
type EnrichedOrder = Order & { lines: EnrichedLine[] };

const FULFILL_PILL: Record<string, string> = {
  awaiting_payment: "pill-zinc",
  processing:       "pill-blue",
  awaiting_stock:   "pill-amber",
  fulfilled:        "pill-green",
  cancelled:        "pill-red",
};

const ADDON_LABELS: Record<string, string> = {
  live:     "Live Streaming",
  balanced: "Balanced Performance",
  express:  "Express Priority",
};
const addonLabel = (id: string) => ADDON_LABELS[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

const INPUT_LABELS: Record<string, string> = {
  "server-invite": "Discord server invite",
  "game-username": "Game username",
  "discord-username": "Discord username (duo partner)",
};
function parseNotes(notes: string | null | undefined): { key: string; label: string; value: string }[] {
  if (!notes || notes.startsWith("{")) return [];
  const out: { key: string; label: string; value: string }[] = [];
  for (const chunk of notes.split(" | ")) {
    const m = chunk.match(/^([a-z][a-z0-9-]*):\s*(.+)$/i);
    if (!m) continue;
    const key = m[1];
    if (key === "quantity") continue;
    const baseMatch = key.match(/^(.*?)-(\d{1,3})$/);
    const baseKey = baseMatch ? baseMatch[1] : key;
    const idx = baseMatch ? parseInt(baseMatch[2], 10) : null;
    const baseLabel = INPUT_LABELS[baseKey] ?? baseKey.replace(/-/g, " ");
    const label = idx !== null ? `${baseLabel} #${idx}` : baseLabel;
    const value = m[2].trim();
    if (value) out.push({ key, label, value });
  }
  return out;
}

const EXPLORERS: Record<string, { name: string; build: (h: string) => string }> = {
  btc:       { name: "mempool.space", build: (h) => `https://mempool.space/tx/${h}` },
  eth:       { name: "Etherscan",     build: (h) => `https://etherscan.io/tx/${h}` },
  usdterc20: { name: "Etherscan",     build: (h) => `https://etherscan.io/tx/${h}` },
  usdttrc20: { name: "Tronscan",      build: (h) => `https://tronscan.org/#/transaction/${h}` },
  ltc:       { name: "Blockchair",    build: (h) => `https://blockchair.com/litecoin/transaction/${h}` },
  sol:       { name: "Solscan",       build: (h) => `https://solscan.io/tx/${h}` },
  doge:      { name: "Blockchair",    build: (h) => `https://blockchair.com/dogecoin/transaction/${h}` },
  bnbbsc:    { name: "BscScan",       build: (h) => `https://bscscan.com/tx/${h}` },
};

export default function InboxQueue({ orders }: { orders: EnrichedOrder[] }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deliverable, setDeliverable] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  // Global density toggle. Compact = single-row summary per order, useful
  // for clearing a long queue at a glance. Expanded = full details and
  // customer inputs inline.
  const [viewMode, setViewMode] = useState<"compact" | "expanded">("compact");

  // Keyboard nav — ↑/↓ moves the highlighted card, Enter opens Deliver.
  const [sel, setSel] = useState(-1);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (!orders.length) return;
      if (e.key === "j") {
        e.preventDefault();
        setSel((i) => Math.min(orders.length - 1, i < 0 ? 0 : i + 1));
      } else if (e.key === "k") {
        e.preventDefault();
        setSel((i) => Math.max(0, i < 0 ? 0 : i - 1));
      } else if (e.key === "Enter" && sel >= 0 && sel < orders.length) {
        e.preventDefault();
        setEditingId(orders[sel].id);
      } else if (e.key === "Escape") {
        setSel(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [orders, sel]);

  async function markDelivered(id: string) {
    if (!deliverable.trim()) return;
    setBusyId(id);
    try {
      const r = await fetch(`/api/orders/${id}/deliver`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deliverable }),
      });
      if (r.ok) {
        setEditingId(null);
        setDeliverable("");
        window.location.reload();
      } else {
        alert("Failed to mark delivered");
      }
    } finally {
      setBusyId(null);
    }
  }

  if (orders.length === 0) {
    return (
      <div className="panel p-12 text-center text-[var(--text-muted)]">
        <p className="text-base mb-1">Inbox is clear.</p>
        <p className="text-xs text-[var(--text-dim)]">All paid orders have been fulfilled.</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex justify-end mb-3">
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-3)] overflow-hidden">
          <button
            type="button"
            onClick={() => setViewMode("compact")}
            aria-pressed={viewMode === "compact"}
            className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ${
              viewMode === "compact"
                ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            Compact
          </button>
          <button
            type="button"
            onClick={() => setViewMode("expanded")}
            aria-pressed={viewMode === "expanded"}
            className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 border-l border-[var(--border)] ${
              viewMode === "expanded"
                ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>
            Expanded
          </button>
        </div>
      </div>
    <div className={`flex flex-col ${viewMode === "compact" ? "gap-1.5" : "gap-3"}`}>
      {orders.map((o, idx) => {
        const focused = idx === sel;
        const inputs = parseNotes(o.notes);
        const totalQty = o.lines.length > 0 ? o.lines.reduce((s, l) => s + l.quantity, 0) : 1;
        const isEditing = editingId === o.id;
        const isBusy = busyId === o.id;
        const hasBoost = o.lines.some((l) => l.boostFrom);
        const hasInvite = inputs.some((i) => i.key.startsWith("server-invite"));
        const hasDuo = inputs.some((i) => i.key.startsWith("discord-username"));
        const summary = o.lines.length > 0
          ? o.lines.map((l) => `${l.quantity}× ${l.productName}`).join(", ")
          : o.productName;

        // Compact mode — single dense row per order. The deliver button
        // expands into its own block below the row when active so the
        // textarea + paste flow still has room.
        if (viewMode === "compact") {
          return (
            <article key={o.id} onMouseEnter={() => setSel(idx)} className={`panel px-3 py-2 flex flex-col gap-2 ${focused ? "border-[var(--primary)]/60 shadow-[0_0_0_1px_var(--primary)]/20" : ""}`}>
              <div className="flex items-center gap-3 text-xs">
                <span className="font-mono text-[var(--text-muted)] shrink-0">{o.id.slice(0, 8)}</span>
                {totalQty > 1 && <span className="pill pill-zinc text-[10px]">×{totalQty}</span>}
                {hasBoost && <span className="pill pill-purple text-[10px]">Boost</span>}
                {hasInvite && <span className="pill pill-blue text-[10px]">Invite</span>}
                {hasDuo && <span className="pill pill-amber text-[10px]">Duo</span>}
                <span className="flex-1 min-w-0 truncate text-[var(--text)]" title={summary}>{summary}</span>
                <span className="shrink-0 font-mono tabular-nums text-[var(--text)]">
                  {o.payAmount ? (
                    <>
                      <span className="font-bold">{o.payAmount}</span>
                      <span className="text-[10px] uppercase tracking-wider font-bold text-[var(--text-muted)] ml-1">{o.payCurrency ?? ""}</span>
                      <span className="text-[var(--text-dim)] ml-2">(${o.amount} USD)</span>
                    </>
                  ) : (
                    <>
                      <span className="font-bold">${o.amount}</span>
                      {o.payCurrency && (
                        <span className="text-[10px] uppercase tracking-wider font-bold text-[var(--text-muted)] ml-1">{o.payCurrency}</span>
                      )}
                    </>
                  )}
                  {o.couponCode && o.discountApplied && (
                    <span
                      className="ml-2 text-[10px] font-mono text-[#4ade80]"
                      title={`Subtotal $${(Number(o.amount) + Number(o.discountApplied)).toFixed(2)} − ${o.couponCode} ($${Number(o.discountApplied).toFixed(2)})`}
                    >
                      {o.couponCode} (−${Number(o.discountApplied).toFixed(2)})
                    </span>
                  )}
                </span>
                <a
                  href={`https://deathbed.cc/shop/${o.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open customer view"
                  className="shrink-0 inline-flex items-center text-[var(--text-muted)] hover:text-[var(--primary)]"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17l9.2-9.2M17 17V7H7"/></svg>
                </a>
                {!isEditing && (
                  <button
                    onClick={() => setEditingId(o.id)}
                    className="shrink-0 text-xs font-semibold px-3 py-1 rounded-md bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                  >
                    Deliver →
                  </button>
                )}
              </div>
              {isEditing && (
                <div className="flex flex-col gap-2">
                  <textarea
                    autoFocus
                    placeholder="paste deliverables"
                    value={deliverable}
                    onChange={(e) => setDeliverable(e.target.value)}
                    rows={Math.max(2, Math.min(6, deliverable.split("\n").length))}
                    className="w-full px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border-2)] text-xs font-mono leading-relaxed focus:outline-none focus:border-[var(--primary)]/60 resize-y"
                  />
                  <div className="flex justify-end gap-2 items-center">
                    <span className="text-[10px] text-[var(--text-dim)] mr-auto">
                      {deliverable.split(/\r?\n/).filter((l) => l.trim()).length} line{deliverable.split(/\r?\n/).filter((l) => l.trim()).length === 1 ? "" : "s"}
                    </span>
                    <button
                      onClick={() => { setEditingId(null); setDeliverable(""); }}
                      className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => markDelivered(o.id)}
                      disabled={isBusy || !deliverable.trim()}
                      className="text-xs font-semibold px-3 py-1 rounded-md bg-[#4ade80]/15 border border-[#4ade80]/40 text-[#4ade80] hover:bg-[#4ade80]/25 disabled:opacity-50"
                    >
                      {isBusy ? "Sending…" : "Send"}
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        }

        return (
          <article key={o.id} onMouseEnter={() => setSel(idx)} className={`panel p-5 flex flex-col gap-4 ${focused ? "border-[var(--primary)]/60 shadow-[0_0_0_1px_var(--primary)]/20" : ""}`}>
            {/* Header line — products + qty + amount + status + age */}
            <header className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`pill ${FULFILL_PILL[o.fulfillmentStatus] || "pill-zinc"}`}>
                    {o.fulfillmentStatus.replace(/_/g, " ")}
                  </span>
                  {totalQty > 1 && <span className="pill pill-zinc">Bulk · {totalQty}</span>}
                  {hasBoost && <span className="pill pill-purple">Boost</span>}
                  {hasInvite && <span className="pill pill-blue">Invite{inputs.filter((i) => i.key.startsWith("server-invite")).length > 1 ? "s" : ""}</span>}
                  {hasDuo && <span className="pill pill-amber">Duo</span>}
                </div>
                <h2 className="text-base font-bold text-[var(--text)] leading-tight">
                  {o.lines.length > 0
                    ? o.lines.map((l) => `${l.quantity}× ${l.productName}`).join(", ")
                    : o.productName}
                </h2>
                <div className="text-[11px] text-[var(--text-dim)] flex gap-3 flex-wrap items-center">
                  <span>{new Date(o.createdAt).toLocaleString()}</span>
                  <span className="font-mono">{o.id.slice(0, 8)}</span>
                  {o.customerEmail && <span className="font-mono">{o.customerEmail}</span>}
                  <a
                    href={`https://deathbed.cc/shop/${o.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open customer order page in a new tab"
                    className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
                  >
                    Open customer view
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17l9.2-9.2M17 17V7H7"/></svg>
                  </a>
                </div>
              </div>
              <div className="text-right shrink-0">
                {o.payAmount ? (
                  <>
                    <p className="text-2xl font-extrabold brand-text leading-none font-mono tabular-nums">
                      {o.payAmount}
                      <span className="text-sm ml-1 text-[var(--text-muted)]">{o.payCurrency?.toUpperCase() ?? ""}</span>
                    </p>
                    <p className="text-[11px] text-[var(--text-dim)] mt-1">${o.amount} USD</p>
                  </>
                ) : (
                  <>
                    <p className="text-2xl font-extrabold brand-text leading-none">${o.amount}</p>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] mt-1">{o.payCurrency?.toUpperCase() ?? o.currency}</p>
                  </>
                )}
                {o.couponCode && o.discountApplied && (
                  <p
                    className="text-[10px] mt-1 font-mono text-[#4ade80]"
                    title={`Subtotal $${(Number(o.amount) + Number(o.discountApplied)).toFixed(2)} − ${o.couponCode} ($${Number(o.discountApplied).toFixed(2)})`}
                  >
                    {o.couponCode} (−${Number(o.discountApplied).toFixed(2)})
                  </p>
                )}
              </div>
            </header>

            {viewMode === "expanded" && (
            <>
            {/* Per-line boost detail / deliverables */}
            {o.lines.length > 0 && (
              <div className="flex flex-col gap-2">
                {o.lines.map((l) => (
                  <div key={l.id} className="panel-quiet px-3 py-2 flex flex-col gap-2 text-xs">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-semibold text-[var(--text)]">{l.quantity}× {l.productName}</span>
                        {l.boostFrom && l.boostTo && (
                          <span className="text-[var(--text-muted)]">↳ {l.boostFrom} → {l.boostTo}{l.boostMode ? ` · ${l.boostMode}` : ""}</span>
                        )}
                        {Array.isArray(l.boostAddons) && l.boostAddons.length > 0 && (
                          <span className="text-[var(--text-dim)]">↳ add-ons: {(l.boostAddons as string[]).map(addonLabel).join(", ")}</span>
                        )}
                      </div>
                      <span className={`pill ${FULFILL_PILL[l.fulfillmentStatus] || "pill-zinc"}`}>
                        {l.fulfillmentStatus.replace(/_/g, " ")}
                      </span>
                    </div>
                    {l.instructions && (
                      <div className="border-t border-[var(--border)]/40 pt-2">
                        <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold mb-1">Fulfillment instructions</p>
                        <p className="text-xs text-[var(--text-muted)] whitespace-pre-wrap">{l.instructions}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Customer inputs */}
            {inputs.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {inputs.map((inp) => (
                  <div key={inp.key} className="panel-quiet px-3 py-2 flex flex-col gap-0.5 text-xs">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{inp.label}</span>
                    <span className="font-mono break-all text-[var(--text)]">{inp.value}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Tx link */}
            {o.cryptoTx && (
              <div className="flex flex-col gap-1 text-xs">
                <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Tx hash</span>
                <code className="font-mono text-[11px] break-all text-[var(--text)] bg-[var(--bg)] border border-[var(--border)] rounded px-2 py-1.5">{o.cryptoTx}</code>
                {o.payCurrency && EXPLORERS[o.payCurrency] && (
                  <a
                    href={EXPLORERS[o.payCurrency].build(o.cryptoTx)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="self-start inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    View on {EXPLORERS[o.payCurrency].name}
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17l9.2-9.2M17 17V7H7"/></svg>
                  </a>
                )}
              </div>
            )}
            </>
            )}

            {/* Deliver action */}
            <div className="flex justify-end items-center gap-2 border-t border-[var(--border)] pt-3">
              {!isEditing ? (
                <button
                  onClick={() => setEditingId(o.id)}
                  className="text-sm font-semibold px-4 py-2 rounded-lg bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                >
                  Deliver →
                </button>
              ) : (
                <div className="flex flex-col gap-2 w-full">
                  <textarea
                    autoFocus
                    placeholder="paste deliverables"
                    value={deliverable}
                    onChange={(e) => setDeliverable(e.target.value)}
                    rows={Math.max(2, Math.min(8, deliverable.split("\n").length))}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border-2)] text-sm font-mono leading-relaxed focus:outline-none focus:border-[var(--primary)]/60 resize-y"
                  />
                  <div className="flex justify-end gap-2 items-center">
                    <span className="text-[11px] text-[var(--text-dim)] mr-auto">
                      {deliverable.split(/\r?\n/).filter((l) => l.trim()).length} line{deliverable.split(/\r?\n/).filter((l) => l.trim()).length === 1 ? "" : "s"}
                    </span>
                    <button
                      onClick={() => { setEditingId(null); setDeliverable(""); }}
                      className="text-sm font-semibold px-3 py-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => markDelivered(o.id)}
                      disabled={isBusy || !deliverable.trim()}
                      className="text-sm font-semibold px-4 py-2 rounded-lg bg-[#4ade80]/15 border border-[#4ade80]/40 text-[#4ade80] hover:bg-[#4ade80]/25 disabled:opacity-50"
                    >
                      {isBusy ? "Sending…" : "Send"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
    </>
  );
}
