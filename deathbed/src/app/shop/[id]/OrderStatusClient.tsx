"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCurrency } from "../../CurrencyContext";
import DeathbedArt from "../DeathbedArt";

type Snapshot = {
  id: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  deliverable: string | null;
  cryptoTx: string | null;
  payCurrency: string | null;
  productName: string;
  amount: string;
  currency: string;
  paidAt: string | null;
  deliveredAt: string | null;
  productId?: string;
  instructions?: string | null;
  items?: Array<{
    name: string;
    quantity: number;
    price: number;
    deliverables?: string[];
    fulfillmentStatus?: string;
    boostFrom?: string | null;
    boostTo?: string | null;
    boostMode?: string | null;
    boostAddons?: string[] | null;
  }>;
  customerEmail?: string | null;
  userInputs?: Array<{ key: string; label: string; value: string }>;
  isTestOrder?: boolean;
  couponCode?: string | null;
  discountApplied?: string | null;
};

function InputEdit({
  orderId,
  label,
  inputKey,
  current,
  locked,
}: {
  orderId: string;
  label: string;
  inputKey: string;
  current: string;
  locked: boolean;
}) {
  const [value, setValue] = useState(current);
  const [saved, setSaved] = useState(current);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => { if (!submitting) { setSaved(current); } }, [current, submitting]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || locked) return;
    setErr(null);
    setSubmitting(true);
    try {
      const r = await fetch(`/api/order/${orderId}/inputs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: inputKey, value: value.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(j?.error || `Couldn't save (${r.status}).`);
      else { setSaved(j.value ?? value.trim()); setJustSaved(true); }
    } catch {
      setErr("Network error. Try again.");
    } finally { setSubmitting(false); }
  }

  if (locked) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">{label}</p>
        <code className="px-3 py-3 sm:px-4 sm:py-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs sm:text-sm break-all whitespace-pre-wrap text-[var(--text)]">
          {current}
        </code>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <p className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">{label}</p>
      <div className="flex items-center gap-2 sm:gap-3">
        <input
          type="text"
          value={value}
          onChange={(e) => { setValue(e.target.value); setJustSaved(false); }}
          disabled={submitting}
          className="flex-1 px-3 py-3 sm:px-4 sm:py-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs sm:text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-60 font-mono"
        />
        <button
          type="submit"
          disabled={submitting}
          className="shrink-0 inline-flex items-center gap-2 px-4 py-3 sm:py-3.5 rounded-lg text-sm font-semibold bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-[var(--primary)] hover:bg-[var(--primary)]/20 disabled:opacity-50"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
      </div>
      {err && <p className="text-xs text-[#f87171]">{err}</p>}
      {justSaved && saved === value.trim() && !err && (
        <p className="text-xs text-[var(--text-muted)]">Saved.</p>
      )}
    </form>
  );
}

function EmailOptIn({ orderId, current, locked }: { orderId: string; current: string | null; locked: boolean }) {
  const [email, setEmail] = useState(current ?? "");
  const [saved, setSaved] = useState<string | null>(current);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  // Sync prop changes (snapshot updates) into local state when the form is idle.
  useEffect(() => { if (!submitting) setSaved(current ?? null); }, [current, submitting]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (submitting || locked) return;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErr("this isn't a valid email");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`/api/order/${orderId}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(j?.error || `Couldn't save (${r.status}).`);
      } else {
        setSaved(j.email ?? null);
        setJustSaved(true);
      }
    } catch {
      setErr("Network error. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 mt-2">
      <p className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">
        email (optional) — get notified when your order is delivered
      </p>
      <form onSubmit={submit} className="flex items-center gap-2 sm:gap-3">
        <input
          type="email"
          placeholder={locked ? "" : "you@example.com"}
          value={email}
          onChange={(e) => { setEmail(e.target.value); setJustSaved(false); }}
          disabled={submitting || locked}
          className="flex-1 px-3 py-3 sm:px-4 sm:py-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={submitting || locked}
          className="shrink-0 inline-flex items-center gap-2 px-4 py-3 sm:py-3.5 rounded-lg text-sm font-semibold bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-[var(--primary)] hover:bg-[var(--primary)]/20 disabled:opacity-50 disabled:hover:bg-[var(--primary)]/10"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
      </form>
      {err && <p className="text-xs text-[#f87171]">{err}</p>}
      {locked && (
        <p className="text-[0.65rem] text-[var(--text-muted)] italic">
          Locked. Order is already processing. {saved ? "We'll email " : "No email on file."}
          {saved && <span className="text-[var(--text)] font-mono not-italic">{saved}</span>}
          {saved && " when delivery completes."}
        </p>
      )}
      {justSaved && saved && saved === email.trim() && !err && (
        <p className="text-xs text-[var(--text-muted)]">
          We&apos;ll email <span className="text-[var(--text)] font-mono">{saved}</span> as soon as your order is fulfilled.
        </p>
      )}
    </div>
  );
}

// Map coin code → block explorer { name, urlForHash(hash) }.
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

const PAYMENT_STAGES = [
  { key: "sent",       label: "Sent",       match: (s: string) => s !== "waiting" },
  { key: "confirming", label: "Confirming", match: (s: string) => s === "confirming" || s === "confirmed" },
  { key: "confirmed",  label: "Confirmed",  match: (s: string) => s === "confirmed" },
];

const FULFILLMENT_STAGES = [
  { key: "received",   label: "Order received", match: (s: string) => s !== "awaiting_payment" },
  { key: "processing", label: "Processing",     match: (s: string) => s === "processing" || s === "awaiting_stock" || s === "fulfilled" },
  { key: "delivered",  label: "Delivered",      match: (s: string) => s === "fulfilled" },
];

function TelegramContact() {
  return (
    <a
      href="https://t.me/deathbedgateway"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact us on Telegram"
      className="inline-flex items-center gap-1.5 text-[0.7rem] uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors"
    >
      contact
      <span
        aria-hidden="true"
        style={{
          display: "inline-flex",
          color: "#c93535",
          filter:
            "drop-shadow(0 0 5px rgba(232, 90, 90, 0.6)) drop-shadow(0 0 14px rgba(232, 90, 90, 0.3)) drop-shadow(0 0 26px rgba(176, 46, 46, 0.2))",
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
        </svg>
      </span>
    </a>
  );
}

function ShareButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window === "undefined") return;
        navigator.clipboard?.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-3)] border border-[var(--border-2)] text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--primary)]/40"
    >
      {copied ? (
        <>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          Link copied
        </>
      ) : (
        <>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
          Copy link
        </>
      )}
    </button>
  );
}

function OrderIdCopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label="Copy order number"
      onClick={() => {
        navigator.clipboard?.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="shrink-0 inline-flex items-center gap-2 px-4 py-3 sm:py-3.5 rounded-lg text-sm font-semibold bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-[var(--primary)] hover:bg-[var(--primary)]/20 transition-colors"
    >
      {copied ? (
        <>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          Copied
        </>
      ) : (
        <>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
          Copy
        </>
      )}
    </button>
  );
}

function StageBar({ stages, current, terminal }: { stages: typeof PAYMENT_STAGES; current: string; terminal?: "failed" | null }) {
  return (
    <div className="flex items-center gap-2 sm:gap-4 w-full">
      {stages.map((s, i) => {
        const active = terminal ? false : s.match(current);
        return (
          <div key={s.key} className="flex items-center gap-2 sm:gap-4 flex-1">
            <div className="flex flex-col items-center gap-2 flex-1">
              <div
                className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                  terminal === "failed"
                    ? "border-red-500/60 bg-red-500/15 text-[#f87171]"
                    : active
                    ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                    : "border-[var(--border-2)] bg-[var(--bg-3)] text-[var(--text-dim)]"
                }`}
              >
                {terminal === "failed" ? "✕" : active ? "✓" : i + 1}
              </div>
              <span className={`text-[0.6rem] sm:text-xs font-semibold uppercase tracking-wider text-center ${active ? "text-[var(--text)]" : "text-[var(--text-muted)]"}`}>
                {s.label}
              </span>
            </div>
            {i < stages.length - 1 && (
              <div className={`flex-1 h-0.5 -mt-5 transition-colors ${
                terminal === "failed" ? "bg-red-500/30" :
                stages[i + 1].match(current) ? "bg-[var(--primary)]" :
                "bg-[var(--border-2)]"
              }`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function OrderStatusClient({ orderId }: { orderId: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const { format } = useCurrency();

  // Defensive: the homepage's pre-paint script may have hidden the document
  // before redirecting here. Restore visibility on mount.
  useEffect(() => {
    document.documentElement.style.visibility = "";
  }, []);

  useEffect(() => {
    let alive = true;
    let es: EventSource | null = null;

    const connect = () => {
      if (!alive) return;
      es = new EventSource(`/api/order/${orderId}/stream`);
      es.addEventListener("snapshot", (e) => {
        try { setSnap(JSON.parse((e as MessageEvent).data)); }
        catch {}
      });
      es.addEventListener("error", (e) => {
        const data = (e as MessageEvent).data;
        if (typeof data === "string") {
          try {
            const j = JSON.parse(data);
            if (j?.error === "not_found") setErr("Order not found.");
          } catch {}
        }
        // Browser handles reconnects natively on transport errors.
      });
    };

    connect();
    return () => {
      alive = false;
      es?.close();
    };
  }, [orderId]);

  const paymentTerminal =
    snap?.paymentStatus === "failed" || snap?.paymentStatus === "expired" || snap?.paymentStatus === "refunded"
      ? "failed"
      : null;

  return (
    <div style={{ zoom: 0.73 }}>
      {/* Full-viewport backdrop — fixed so the ASCII art has room to render
          at the full size without being clipped by the 820px content column. */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10" aria-hidden="true">
        <div
          className="section-bg-art order-bg"
          style={{
            opacity: 0.75,
            filter: "brightness(1.35) saturate(1.4)",
          }}
        >
          <DeathbedArt />
        </div>
      </div>

      <div className="max-w-[820px] mx-auto px-4 md:px-6 lg:px-8 py-6">
        <nav className="navbar">
        <div className="nav-inner">
          <Link href="/" target="_blank" rel="noopener noreferrer" className="nav-brand brand-text">deathbed</Link>
          <div className="nav-links">
            <Link href="/#products" target="_blank" rel="noopener noreferrer" className="nav-link">Shop</Link>
          </div>
        </div>
      </nav>

      <div className="pt-3 pb-8 flex flex-col gap-5">
        <header className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex items-baseline gap-3 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                Your order
              </h1>
              <span className="text-[0.65rem] tracking-wider text-[var(--text-muted)]">
                *you can bookmark this page to return to it
              </span>
            </div>
            {snap && (() => {
              const paymentLabel =
                snap.paymentStatus === "confirmed"
                  ? (snap.payCurrency ? `paid in ${snap.payCurrency.toUpperCase()}` : "paid")
                  : (snap.paymentStatus === "failed" || snap.paymentStatus === "expired" || snap.paymentStatus === "refunded")
                  ? `payment ${snap.paymentStatus}`
                  : "waiting for payment";
              const items = snap.items && snap.items.length > 0
                ? snap.items
                : [{ name: snap.productName, quantity: 1, price: Number(snap.amount) }];
              return (
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-[var(--text-muted)]">
                    {items.map((i) => `${i.quantity}x ${i.name}`).join(" + ")}
                    {" · "}
                    {snap.couponCode && snap.discountApplied ? (
                      <>
                        <span className="line-through opacity-60 mr-1">
                          {format(Number(snap.amount) + Number(snap.discountApplied))}
                        </span>
                        <span className="text-[var(--text)] font-semibold">
                          {format(Number(snap.amount))}
                        </span>
                        <span className="text-[#4ade80] font-semibold ml-1.5">
                          ({snap.couponCode})
                        </span>
                      </>
                    ) : (
                      format(Number(snap.amount))
                    )}
                    {` · ${paymentLabel}`}
                    <span aria-hidden="true"> · </span>
                    <button
                      type="button"
                      onClick={() => setReceiptOpen((v) => !v)}
                      className="underline decoration-dotted underline-offset-2 hover:text-[var(--primary)]"
                    >
                      {receiptOpen ? "hide receipt" : "expand receipt"}
                    </button>
                  </p>
                  {receiptOpen && (
                    <div className="rounded-lg bg-[var(--bg-3)] border border-[var(--border-2)] p-3 sm:p-4 flex flex-col gap-1.5 text-sm">
                      <p className="text-[0.6rem] uppercase tracking-wider font-bold text-[var(--text-dim)] mb-1">
                        Receipt
                      </p>
                      {items.map((i, idx) => (
                        <div key={idx} className="flex flex-col gap-1">
                          <div className="flex justify-between gap-3">
                            <span className="text-[var(--text-muted)]">{i.quantity}× {i.name}</span>
                            <span className="font-mono">{format(i.price * i.quantity)}</span>
                          </div>
                          {(i.boostFrom || i.boostMode || (i.boostAddons && i.boostAddons.length > 0)) && (
                            <div className="text-[0.65rem] text-[var(--text-dim)] pl-2 flex flex-col gap-0.5">
                              {i.boostFrom && i.boostTo && (
                                <span>↳ {i.boostFrom} → {i.boostTo}</span>
                              )}
                              {i.boostMode && (
                                <span>↳ mode: {i.boostMode}</span>
                              )}
                              {i.boostAddons && i.boostAddons.length > 0 && (
                                <span>↳ add-ons: {i.boostAddons.join(", ")}</span>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                      {snap.couponCode && snap.discountApplied && (
                        <div className="border-t border-[var(--border)] mt-1 pt-2 flex justify-between gap-3 text-[#4ade80]">
                          <span>Coupon · <span className="font-mono">{snap.couponCode}</span></span>
                          <span className="font-mono">−{format(Number(snap.discountApplied))}</span>
                        </div>
                      )}
                      <div className={`${snap.couponCode ? "" : "border-t border-[var(--border)] mt-1 pt-2"} flex justify-between gap-3 font-semibold`}>
                        <span>Total</span>
                        <span className="font-mono brand-text inline-flex items-baseline gap-2">
                          {snap.couponCode && snap.discountApplied && (
                            <span className="text-[var(--text-dim)] line-through font-normal">
                              {format(Number(snap.amount) + Number(snap.discountApplied))}
                            </span>
                          )}
                          {format(Number(snap.amount))}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
          <ShareButton />
        </header>

        {err && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-[#f87171]">
            {err}
          </div>
        )}

        {snap && (
          <>
            {/* Payment status */}
            <section className="rounded-2xl bg-[var(--bg-3)] border border-[var(--border-2)] p-5 sm:p-6 flex flex-col gap-5">
              <header className="flex items-baseline justify-between gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-[var(--primary)]">Payment</h2>
                <span className="text-[0.65rem] uppercase tracking-wider text-[var(--text-muted)]">
                  {snap.paymentStatus}
                </span>
              </header>
              <StageBar stages={PAYMENT_STAGES} current={snap.paymentStatus} terminal={paymentTerminal} />
              {snap.cryptoTx && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs text-[var(--text-muted)] break-all">
                    TX: <span className="font-mono text-[var(--text)]">{snap.cryptoTx}</span>
                  </p>
                  {snap.payCurrency && EXPLORERS[snap.payCurrency] && (
                    <a
                      href={EXPLORERS[snap.payCurrency].build(snap.cryptoTx)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="self-start inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
                    >
                      View on {EXPLORERS[snap.payCurrency].name}
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17l9.2-9.2M17 17V7H7" /></svg>
                    </a>
                  )}
                </div>
              )}
              {paymentTerminal === "failed" && (
                <p className="text-xs text-[#f87171]">
                  Payment {snap.paymentStatus}. If you sent funds and this looks wrong, contact support with this order number.
                </p>
              )}
              {snap.paymentStatus === "waiting" && (
                <p className="text-xs text-[var(--text-muted)]">
                  Waiting for your payment to appear on the blockchain.
                </p>
              )}
              {snap.paymentStatus === "confirming" && (
                <p className="text-xs text-[var(--text-muted)]">
                  Detected on chain — waiting for enough confirmations to lock it in.
                </p>
              )}
            </section>

            {/* Fulfillment status */}
            <section className="rounded-2xl bg-[var(--bg-3)] border border-[var(--border-2)] p-5 sm:p-6 flex flex-col gap-5">
              <header className="flex items-baseline justify-between gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-[var(--primary)]">Order</h2>
                <span className="text-[0.65rem] uppercase tracking-wider text-[var(--text-muted)]">
                  {snap.fulfillmentStatus.replace(/_/g, " ")}
                </span>
              </header>
              <StageBar stages={FULFILLMENT_STAGES} current={snap.fulfillmentStatus} terminal={snap.fulfillmentStatus === "cancelled" ? "failed" : null} />

              <EmailOptIn
                orderId={snap.id}
                current={snap.customerEmail ?? null}
                locked={snap.fulfillmentStatus !== "awaiting_payment"}
              />

              {/* User-provided inputs at checkout (Discord invite, game
                  username, etc) — shown read-only. Editing locked once the
                  order leaves awaiting_payment. */}
              {snap.userInputs && snap.userInputs.length > 0 && (
                <div className="flex flex-col gap-3 mt-2">
                  {snap.userInputs.map((inp) => (
                    <InputEdit
                      key={inp.key}
                      orderId={snap.id}
                      label={inp.label}
                      inputKey={inp.key}
                      current={inp.value}
                      locked={snap.fulfillmentStatus !== "awaiting_payment"}
                    />
                  ))}
                  <p className="text-[0.65rem] text-[var(--text-muted)] italic">
                    {snap.fulfillmentStatus === "awaiting_payment"
                      ? "you can edit this until the order starts processing."
                      : "Locked. Order is already processing."}
                  </p>
                </div>
              )}

              {/* Instructions — always rendered. Shows real instructions
                  after fulfillment; placeholder copy beforehand. */}
              <div className="flex flex-col gap-2 mt-2">
                <p className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">instructions</p>
                <code className="px-3 py-3 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm whitespace-pre-wrap leading-relaxed">
                  {snap.fulfillmentStatus === "fulfilled" && snap.instructions
                    ? snap.instructions
                    : <span className="text-[var(--text-dim)] italic">Instructions for redeeming your order will appear here once it&apos;s delivered.</span>}
                </code>
              </div>

              {/* Product / deliverable — per line. Renders placeholder until any
                  line has deliverables; replaces with the per-line list once
                  fulfillment lands. */}
              <div className="flex flex-col gap-2 mt-2">
                <p className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">product</p>
                {(() => {
                  const lines = snap.items ?? [];
                  const anyDelivered = lines.some((l) => (l.deliverables ?? []).length > 0)
                    || (!!snap.deliverable && snap.fulfillmentStatus === "fulfilled");
                  if (!anyDelivered) {
                    return (
                      <code className="px-3 py-3 sm:px-4 sm:py-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs sm:text-sm">
                        <span className="text-[var(--text-dim)] italic">Your product (key, link, or code) will appear here once your order is fulfilled.</span>
                      </code>
                    );
                  }
                  // Prefer per-line deliverables if available (new schema).
                  const lineDeliverables = lines.filter((l) => (l.deliverables ?? []).length > 0);
                  if (lineDeliverables.length > 0) {
                    return (
                      <div className="flex flex-col gap-3">
                        {lineDeliverables.map((l, idx) => (
                          <div key={idx} className="flex flex-col gap-1.5">
                            <p className="text-[0.65rem] uppercase tracking-wider text-[var(--text-muted)]">
                              {l.quantity}× {l.name}
                            </p>
                            {(l.deliverables ?? []).map((d, di) => (
                              <div key={di} className="flex items-center gap-2 sm:gap-3">
                                <code className="flex-1 px-3 py-3 sm:px-4 sm:py-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs sm:text-sm break-all whitespace-pre-wrap">
                                  {d}
                                </code>
                                <OrderIdCopyButton value={d} />
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    );
                  }
                  // Legacy fallback: single order-level deliverable string.
                  return (
                    <div className="flex items-center gap-2 sm:gap-3">
                      <code className="flex-1 px-3 py-3 sm:px-4 sm:py-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs sm:text-sm break-all whitespace-pre-wrap">
                        {snap.deliverable}
                      </code>
                      <OrderIdCopyButton value={snap.deliverable ?? ""} />
                    </div>
                  );
                })()}
              </div>
              {snap.fulfillmentStatus === "processing" && (
                <p className="text-xs text-[var(--text-muted)]">
                  Payment confirmed. We&apos;re preparing your order — usually 5–30 minutes.
                </p>
              )}
              {snap.fulfillmentStatus === "awaiting_stock" && (
                <p className="text-xs text-[var(--text-muted)]">
                  Payment confirmed. Inventory is being restocked — we&apos;ll deliver as soon as it&apos;s available.
                </p>
              )}
            </section>

            {/* Order number — primary identifier (kept below status so the
                customer sees progress first; this is for support/lookup). */}
            <section className="rounded-2xl bg-[var(--bg-3)] border border-[var(--border-2)] p-5 sm:p-6 flex flex-col gap-4">
              <header className="flex items-baseline justify-between gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-[var(--primary)]">Order number</h2>
                <TelegramContact />
              </header>
              <div className="flex items-center gap-2 sm:gap-3">
                <code className="flex-1 px-3 py-3 sm:px-4 sm:py-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs sm:text-sm font-mono break-all text-[var(--text)] tracking-wider">
                  {orderId}
                </code>
                <OrderIdCopyButton value={orderId} />
              </div>
            </section>

            {/* Order link — bookmarkable URL to return to this page */}
            <section className="rounded-2xl bg-[var(--bg-3)] border border-[var(--border-2)] p-5 sm:p-6 flex flex-col gap-4">
              <header className="flex items-baseline justify-between gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-[var(--primary)]">Order link</h2>
                <span className="text-[0.65rem] tracking-wider text-[var(--text-muted)]">
                  *you can bookmark this page to return to it
                </span>
              </header>
              <div className="flex items-center gap-2 sm:gap-3">
                <a
                  href={typeof window !== "undefined" ? window.location.href : `/shop/${orderId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 px-3 py-3 sm:px-4 sm:py-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs sm:text-sm font-mono break-all text-[var(--text)] tracking-wider hover:border-[var(--primary)]/40 hover:text-[var(--primary)] transition-colors"
                >
                  {typeof window !== "undefined" ? window.location.href : `/shop/${orderId}`}
                </a>
                <OrderIdCopyButton value={typeof window !== "undefined" ? window.location.href : `/shop/${orderId}`} />
              </div>
            </section>

            {snap.isTestOrder && (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col gap-3">
                <p className="text-xs uppercase tracking-wider font-bold text-amber-400">
                  Test harness
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  This is a simulated order. Click the button below to walk the state machine forward one step — watch the bars and deliverable section update live via SSE.
                </p>
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={async () => {
                      await fetch(`/api/test/revert/${snap.id}`, { method: "POST" });
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 hover:bg-amber-500/20 font-semibold"
                  >
                    ← Revert state
                  </button>
                  <button
                    onClick={async () => {
                      await fetch(`/api/test/advance/${snap.id}`, { method: "POST" });
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 font-semibold"
                  >
                    Advance state →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        </div>
      </div>
    </div>
  );
}
