"use client";

import { useEffect, useState, useMemo, Fragment } from "react";
import type { Order, OrderLine } from "@/db/schema";

type EnrichedLine = OrderLine & { instructions?: string | null };
type EnrichedOrder = Order & { lines: EnrichedLine[] };

const STATUS_PILL: Record<string, string> = {
  pending:   "pill-amber",
  paid:      "pill-blue",
  delivered: "pill-green",
  refunded:  "pill-purple",
  failed:    "pill-red",
};

const FULFILL_PILL: Record<string, string> = {
  awaiting_payment: "pill-zinc",
  processing:       "pill-blue",
  awaiting_stock:   "pill-amber",
  fulfilled:        "pill-green",
  cancelled:        "pill-red",
};

// Friendly labels for the addon IDs stored in order_lines.boost_addons.
// Falls back to titlecased ID for anything not in the map.
const ADDON_LABELS: Record<string, string> = {
  live:     "Live Streaming",
  balanced: "Balanced Performance",
  express:  "Express Priority",
};
function addonLabel(id: string): string {
  return ADDON_LABELS[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

const INPUT_LABELS: Record<string, string> = {
  "server-invite": "Discord server invite",
  "game-username": "Game username",
  "discord-username": "Discord username (duo partner)",
};

// Map coin code → block explorer for the tx hash link in the expanded panel.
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

const TABS: { key: string; label: string }[] = [
  { key: "all",       label: "All" },
  { key: "pending",   label: "Pending" },
  { key: "paid",      label: "Paid" },
  { key: "delivered", label: "Delivered" },
  { key: "failed",    label: "Failed" },
  { key: "refunded",  label: "Refunded" },
];

export default function OrdersTable({ orders }: { orders: EnrichedOrder[] }) {
  const [filter, setFilter] = useState<string>("paid");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: orders.length };
    for (const o of orders) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  }, [orders]);

  const stats = useMemo(() => ({
    total: orders.length,
    pending: orders.filter((o) => o.status === "pending").length,
    paid: orders.filter((o) => o.fulfillmentStatus !== "fulfilled" && (o.status === "paid" || o.paymentStatus === "confirmed")).length,
    delivered: orders.filter((o) => o.fulfillmentStatus === "fulfilled").length,
    revenue: orders
      .filter((o) => o.status === "paid" || o.status === "delivered")
      .reduce((sum, o) => sum + Number(o.amount), 0),
  }), [orders]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      const fOk = filter === "all" || o.status === filter;
      const email = o.customerEmail ?? "";
      const sOk = !search || email.toLowerCase().includes(search.toLowerCase()) ||
                  o.productName.toLowerCase().includes(search.toLowerCase()) ||
                  o.id.includes(search);
      return fOk && sOk;
    });
  }, [orders, filter, search]);

  // Keyboard nav over the filtered rows. Enter toggles the expanded panel.
  const [sel, setSel] = useState(-1);
  useEffect(() => { setSel(-1); }, [filter, search]);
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
        const id = filtered[sel].id;
        setExpandedId((cur) => (cur === id ? null : id));
      } else if (e.key === "Escape") {
        setSel(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered, sel]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [deliverable, setDeliverable] = useState("");
  const [saving, setSaving] = useState(false);

  async function markDelivered(id: string) {
    if (!deliverable.trim()) return;
    setSaving(true);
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
      setSaving(false);
    }
  }

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <Stat label="Total"          value={stats.total}                   onClick={() => setFilter("all")}       active={filter === "all"} />
        <Stat label="Pending"        value={stats.pending}    accent="amber" onClick={() => setFilter("pending")}  active={filter === "pending"} />
        <Stat label="Needs delivery" value={stats.paid}       accent="blue"  onClick={() => setFilter("paid")}     active={filter === "paid"} />
        <Stat label="Delivered"      value={stats.delivered}  accent="green" onClick={() => setFilter("delivered")} active={filter === "delivered"} />
        <Stat label="Revenue"        value={`$${stats.revenue.toFixed(2)}`} />
      </div>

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
            <span className="tab-count">{counts[t.key] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="flex gap-3 mb-5 flex-wrap items-center">
        <label className="search-wrap">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input
            placeholder="Search email, product, or order id…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="search-input"
          />
        </label>
        <span className="text-xs text-[var(--text-dim)] ml-1">
          {filtered.length} {filtered.length === 1 ? "result" : "results"}
        </span>
      </div>

      <div className="panel overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--bg-2)] text-[var(--text-dim)] text-[0.65rem] uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 text-left font-bold">Action</th>
              <th className="px-4 py-3 text-left font-bold">View</th>
              <th className="px-4 py-3 text-left font-bold">When</th>
              <th className="px-4 py-3 text-left font-bold">Order</th>
              <th className="px-4 py-3 text-left font-bold">Email</th>
              <th className="px-4 py-3 text-left font-bold">Items</th>
              <th className="px-4 py-3 text-right font-bold">Qty</th>
              <th className="px-4 py-3 text-right font-bold">Amount</th>
              <th className="px-4 py-3 text-left font-bold">Payment</th>
              <th className="px-4 py-3 text-left font-bold">Fulfillment</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={10} className="px-4 py-8 text-center text-[var(--text-dim)]">No orders yet.</td></tr>
            )}
            {filtered.map((o, idx) => {
              const focused = idx === sel;
              const isOpen = expandedId === o.id;
              const inputs = parseNotes(o.notes);
              const lines = o.lines;
              const summary = lines.length > 0
                ? lines.map((l) => `${l.quantity}× ${l.productName}`).join(", ")
                : o.productName;
              const totalQty = lines.length > 0
                ? lines.reduce((sum, l) => sum + l.quantity, 0)
                : 1;
              return (
                <Fragment key={o.id}>
                  <tr
                    className={`order-row border-t border-[var(--border)] hover:bg-[var(--bg-2)]/60 cursor-pointer ${isOpen ? "bg-[var(--bg-2)]/70" : ""}${focused ? " bg-[var(--bg-2)]/80" : ""}`}
                    onMouseEnter={() => setSel(idx)}
                    data-open={isOpen}
                    onClick={() => setExpandedId(isOpen ? null : o.id)}
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      {o.fulfillmentStatus !== "fulfilled" && (o.status === "paid" || o.paymentStatus === "confirmed") && editingId !== o.id && (
                        <button onClick={() => setEditingId(o.id)} className="text-[var(--primary)] hover:opacity-80 text-xs font-semibold">
                          Deliver →
                        </button>
                      )}
                      {editingId === o.id && (
                        <div className="flex flex-col gap-1.5 min-w-[260px]">
                          <textarea
                            autoFocus
                            placeholder="paste deliverables"
                            value={deliverable}
                            onChange={(e) => setDeliverable(e.target.value)}
                            rows={Math.max(2, Math.min(6, deliverable.split("\n").length))}
                            className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border-2)] text-xs font-mono leading-relaxed w-full focus:outline-none focus:border-[var(--primary)]/60 resize-y"
                          />
                          <div className="flex justify-end gap-2 items-center">
                            <span className="text-[10px] text-[var(--text-dim)] mr-auto">
                              {deliverable.split(/\r?\n/).filter((l) => l.trim()).length} line{deliverable.split(/\r?\n/).filter((l) => l.trim()).length === 1 ? "" : "s"}
                            </span>
                            <button onClick={() => { setEditingId(null); setDeliverable(""); }} className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]">
                              Cancel
                            </button>
                            <button onClick={() => markDelivered(o.id)} disabled={saving || !deliverable.trim()} className="text-xs font-semibold text-[#4ade80] hover:opacity-80 disabled:opacity-50">
                              Send
                            </button>
                          </div>
                        </div>
                      )}
                      {o.fulfillmentStatus === "fulfilled" && o.deliveredAt && (
                        <span className="text-xs text-[var(--text-dim)]">Delivered {new Date(o.deliveredAt).toLocaleDateString()}</span>
                      )}
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <a
                        href={`https://deathbed.cc/shop/${o.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open customer order page in a new tab"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
                      >
                        Open
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17l9.2-9.2M17 17V7H7"/></svg>
                      </a>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)] whitespace-nowrap">{new Date(o.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text)]">{o.id.slice(0, 8)}</td>
                    <td className="px-4 py-3 text-[var(--text)]">{o.customerEmail ?? <span className="text-[var(--text-dim)] italic">none</span>}</td>
                    <td className="px-4 py-3 text-[var(--text)]">
                      <span className="block max-w-[280px] truncate" title={summary}>{summary}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[var(--text-muted)]">{totalQty}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {o.couponCode && o.discountApplied ? (
                        <>
                          <span className="block text-[10px] text-[var(--text-dim)] line-through font-mono">
                            ${(Number(o.amount) + Number(o.discountApplied)).toFixed(2)}
                          </span>
                          <span className="block font-bold text-[var(--text)]">${o.amount}</span>
                          <span className="block text-[10px] font-mono text-[#4ade80]" title={`-$${Number(o.discountApplied).toFixed(2)} via ${o.couponCode}`}>
                            {o.couponCode}
                          </span>
                        </>
                      ) : (
                        <span className="block font-bold text-[var(--text)]">${o.amount}</span>
                      )}
                      {o.payAmount && (
                        <span className="block text-[10px] text-[var(--text-dim)] font-mono tabular-nums">
                          {o.payAmount} <span className="uppercase">{o.payCurrency ?? ""}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`pill ${STATUS_PILL[o.status] || "pill-zinc"}`}>{o.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`pill ${FULFILL_PILL[o.fulfillmentStatus] || "pill-zinc"}`}>
                        {o.fulfillmentStatus.replace(/_/g, " ")}
                      </span>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-[var(--bg-2)]/40">
                      <td colSpan={10} className="px-6 py-5 border-t border-[var(--border)]">
                        <div className="flex flex-col gap-5">
                          {/* Tag row — bulk / boost / server-invite badges so
                              the staff can clock the order shape at a glance. */}
                          <div className="flex flex-wrap gap-2">
                            {totalQty > 1 && (
                              <span className="pill pill-zinc">Bulk · {totalQty} units</span>
                            )}
                            {lines.some((l) => l.boostFrom) && (
                              <span className="pill pill-purple">Boost order</span>
                            )}
                            {inputs.some((i) => i.key.startsWith("server-invite")) && (
                              <span className="pill pill-blue">Server invite{inputs.filter((i) => i.key.startsWith("server-invite")).length > 1 ? "s" : ""} attached</span>
                            )}
                            {inputs.some((i) => i.key.startsWith("discord-username")) && (
                              <span className="pill pill-amber">Duo · DM customer</span>
                            )}
                          </div>

                          {/* Payment section — pay currency, amount, tx
                              link, payment id, timestamps. */}
                          <div className="panel-quiet p-4">
                            <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold mb-3">Payment</p>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs mb-3">
                              <Detail label="Pay currency" value={o.payCurrency?.toUpperCase() ?? "—"} />
                              <Detail
                                label="Amount"
                                value={o.payAmount
                                  ? `${o.payAmount} ${o.payCurrency?.toUpperCase() ?? ""} ($${o.amount} ${o.currency})`
                                  : `$${o.amount} ${o.currency}`}
                                mono={!!o.payAmount}
                              />
                              <Detail label="Payment status" value={o.paymentStatus} />
                              <Detail label="Payment ID" value={o.paymentId ?? "—"} mono />
                              <Detail label="Created" value={new Date(o.createdAt).toLocaleString()} />
                              <Detail label="Paid at" value={o.paidAt ? new Date(o.paidAt).toLocaleString() : "—"} />
                              <Detail label="Delivered at" value={o.deliveredAt ? new Date(o.deliveredAt).toLocaleString() : "—"} />
                              <Detail label="Method" value={o.paymentMethod ?? "—"} />
                            </div>
                            {o.cryptoTx ? (
                              <div className="flex flex-col gap-1.5">
                                <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Tx hash</span>
                                <code className="block text-xs font-mono bg-[var(--bg)] border border-[var(--border)] rounded px-3 py-2 break-all text-[var(--text)]">{o.cryptoTx}</code>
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
                            ) : (
                              <p className="text-[11px] text-[var(--text-dim)] italic">No on-chain tx recorded yet.</p>
                            )}
                          </div>

                          {/* Order metadata */}
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                            <Detail label="Order UUID" value={o.id} mono />
                            <Detail label="Customer email" value={o.customerEmail ?? "—"} />
                            <Detail label="Fulfillment events" value={String((Array.isArray(o.fulfillmentEvents) ? o.fulfillmentEvents : []).length)} />
                          </div>

                          {lines.length > 0 && (
                            <div className="panel-quiet overflow-hidden">
                              <table className="w-full text-xs">
                                <thead className="bg-[var(--bg-3)] text-[var(--text-dim)] uppercase tracking-wider">
                                  <tr>
                                    <th className="px-3 py-2 text-left">Qty</th>
                                    <th className="px-3 py-2 text-left">Item</th>
                                    <th className="px-3 py-2 text-left">Boost</th>
                                    <th className="px-3 py-2 text-left">Status</th>
                                    <th className="px-3 py-2 text-left">Deliverables</th>
                                    <th className="px-3 py-2 text-right">Unit</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {lines.map((l) => (
                                    <Fragment key={l.id}>
                                      <tr className="border-t border-[var(--border)]">
                                        <td className="px-3 py-2 font-bold text-[var(--text)]">{l.quantity}×</td>
                                        <td className="px-3 py-2 text-[var(--text)]">{l.productName}</td>
                                        <td className="px-3 py-2 text-[var(--text-muted)]">
                                          {l.boostFrom && l.boostTo ? (
                                            <div className="flex flex-col">
                                              <span className="text-[var(--text)]">{l.boostFrom} → {l.boostTo}</span>
                                              {l.boostMode && <span className="text-[var(--text-dim)]">mode: {l.boostMode}</span>}
                                              {Array.isArray(l.boostAddons) && l.boostAddons.length > 0 && (
                                                <span className="text-[var(--text-dim)]">add-ons: {(l.boostAddons as string[]).map(addonLabel).join(", ")}</span>
                                              )}
                                            </div>
                                          ) : <span className="text-[var(--text-dim)]">—</span>}
                                        </td>
                                        <td className="px-3 py-2">
                                          <span className={`pill ${FULFILL_PILL[l.fulfillmentStatus] || "pill-zinc"}`}>
                                            {l.fulfillmentStatus.replace(/_/g, " ")}
                                          </span>
                                        </td>
                                        <td className="px-3 py-2 font-mono text-[11px] text-[var(--text)]">
                                          {Array.isArray(l.deliverables) && (l.deliverables as string[]).length > 0
                                            ? (l.deliverables as string[]).map((d, i) => <div key={i} className="truncate max-w-[280px]">{d}</div>)
                                            : <span className="text-[var(--text-dim)]">—</span>}
                                        </td>
                                        <td className="px-3 py-2 text-right text-[var(--text)]">${l.unitPrice}</td>
                                      </tr>
                                      {l.instructions && (
                                        <tr className="bg-[var(--bg-3)]/40 border-t border-[var(--border)]/40">
                                          <td colSpan={6} className="px-3 py-2">
                                            <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold mb-1">
                                              Fulfillment instructions
                                            </p>
                                            <p className="text-xs text-[var(--text-muted)] whitespace-pre-wrap">{l.instructions}</p>
                                          </td>
                                        </tr>
                                      )}
                                    </Fragment>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {inputs.length > 0 && (
                            <div>
                              <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold mb-2">Customer inputs</p>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                                {inputs.map((inp) => (
                                  <div key={inp.key} className="panel-quiet px-3 py-2 flex flex-col gap-0.5">
                                    <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{inp.label}</span>
                                    <span className="font-mono break-all text-[var(--text)]">{inp.value}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {o.deliverable && (
                            <div>
                              <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold mb-2">Order-level deliverable (legacy)</p>
                              <code className="block text-xs font-mono bg-[var(--bg)] border border-[var(--border)] rounded px-3 py-2 break-all text-[var(--text)]">{o.deliverable}</code>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Stat({ label, value, accent, onClick, active }: {
  label: string;
  value: string | number;
  accent?: "amber" | "green" | "blue";
  onClick?: () => void;
  active?: boolean;
}) {
  const color =
    accent === "amber" ? "text-[#fbbf24]" :
    accent === "green" ? "text-[#4ade80]" :
    accent === "blue"  ? "text-[#60a5fa]" :
                          "brand-text";
  const cls = `stat-card${onClick ? " stat-card-clickable" : ""}${active ? " stat-card-active" : ""}`;
  const content = (
    <>
      <p className="stat-label">{label}</p>
      <p className={`stat-value ${color}`}>{value}</p>
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={`${cls} text-left`}>
        {content}
      </button>
    );
  }
  return <div className={cls}>{content}</div>;
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{label}</span>
      <span className={`${mono ? "font-mono" : ""} break-all text-[var(--text)]`}>{value}</span>
    </div>
  );
}
