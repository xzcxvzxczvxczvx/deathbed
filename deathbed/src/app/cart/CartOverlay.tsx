"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useCart } from "./CartContext";
import { useCurrency } from "../CurrencyContext";
import { useTestMode } from "../TestModeContext";
import CouponInput, { type AppliedCoupon } from "../shop/CouponInput";

const COINS = [
  { code: "btc", name: "Bitcoin", symbol: "BTC" },
  { code: "eth", name: "Ethereum", symbol: "ETH" },
  { code: "usdttrc20", name: "USDT (TRC20)", symbol: "USDT" },
  { code: "usdterc20", name: "USDT (ERC20)", symbol: "USDT" },
  { code: "ltc", name: "Litecoin", symbol: "LTC" },
  { code: "sol", name: "Solana", symbol: "SOL" },
  { code: "doge", name: "Dogecoin", symbol: "DOGE" },
  { code: "bnbbsc", name: "BNB (BSC)", symbol: "BNB" },
];

type View = "cart" | "checkout" | "pay" | "done" | "failed";

type Payment = {
  orderId: string;
  payAddress: string;
  payAmount: number;
  payCurrency: string;
};

export default function CartOverlay() {
  const { items, total, isOpen, close, setQty, remove, clear } = useCart();
  const { format } = useCurrency();
  const { enabled: testMode } = useTestMode();
  const [view, setView] = useState<View>("cart");
  const [confirmClear, setConfirmClear] = useState(false);
  const [tosAccepted, setTosAccepted] = useState(false);
  const [coin, setCoin] = useState("btc");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  // Cart subtotal changes (item added/removed/qty edited) invalidate any
  // previewed coupon — re-apply for an accurate discount.
  useEffect(() => { setCoupon(null); }, [total]);

  // Reset clear-cart confirmation when cart closes or view changes away
  useEffect(() => {
    if (!isOpen || view !== "cart") setConfirmClear(false);
  }, [isOpen, view]);

  // Lock body scroll when open
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [isOpen]);

  // ESC closes
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  // Generate QR
  useEffect(() => {
    if (!payment) { setQrUrl(null); return; }
    QRCode.toDataURL(payment.payAddress, { width: 220, margin: 1 }).then(setQrUrl).catch(() => {});
  }, [payment]);

  // Poll status
  useEffect(() => {
    if (view !== "pay" || !payment) return;
    const interval = setInterval(async () => {
      try {
        const r = await fetch(`/api/order/${payment.orderId}/status`, { cache: "no-store" });
        const j = await r.json();
        if (j.status === "paid" || j.status === "delivered") {
          clearInterval(interval);
          setView("done");
          clear();
        } else if (j.status === "failed") {
          clearInterval(interval);
          setView("failed");
        }
      } catch {}
    }, 10000);
    return () => clearInterval(interval);
  }, [view, payment, clear]);

  async function startCheckout() {
    setErr(null);
    if (items.length === 0) { setErr("Your cart is empty."); return; }
    if (!tosAccepted) { setErr("You must accept the Terms of Service before paying."); return; }
    setSubmitting(true);
    try {
      const r = await fetch("/api/checkout/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payCurrency: coin,
          ...(testMode ? { testMode: true } : {}),
          ...(coupon ? { couponCode: coupon.code } : {}),
          items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Server returned ${r.status}`);
      setPayment(data);
      setView("pay");
    } catch (e: any) {
      setErr(e.message || "Something went wrong — please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setView("cart");
    setPayment(null);
    setErr(null);
    setSubmitting(false);
  }

  function handleClose() {
    close();
    // Small delay so the user doesn't see the view flip while panel slides out
    setTimeout(() => {
      if (view === "done" || view === "failed") reset();
    }, 250);
  }

  return (
    <div
      className={`fixed inset-0 z-[9999] ${isOpen ? "pointer-events-auto" : "pointer-events-none"}`}
      aria-hidden={!isOpen}
    >
      {/* Backdrop */}
      <div
        onClick={handleClose}
        className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-200 ${isOpen ? "opacity-100" : "opacity-0"}`}
      />

      {/* Panel */}
      <aside
        role="dialog"
        aria-label="Cart"
        className={`absolute top-0 right-0 h-full w-full sm:w-[420px] bg-[var(--bg-2)] border-l border-[var(--border-2)] shadow-2xl flex flex-col transition-transform duration-300 ease-out ${isOpen ? "translate-x-0" : "translate-x-full"}`}
      >
        <header className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <h2 className="text-lg font-bold">
            {view === "cart" && "Your Cart"}
            {view === "checkout" && "Checkout"}
            {view === "pay" && "Send Payment"}
            {view === "done" && "Payment Confirmed"}
            {view === "failed" && "Payment Failed"}
          </h2>
          <button
            onClick={handleClose}
            aria-label="Close cart"
            className="p-1.5 rounded hover:bg-white/5 text-[var(--text-muted)]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {view === "cart" && (
            items.length === 0 ? (
              <div className="text-center text-[var(--text-muted)] py-12">
                <p className="mb-2">Your cart is empty.</p>
                <a
                  href="/#products"
                  onClick={(e) => {
                    handleClose();
                    if (window.location.pathname === "/") {
                      e.preventDefault();
                      document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }
                  }}
                  style={{ color: "#f87171", textDecoration: "underline" }}
                >
                  Browse products
                </a>
              </div>
            ) : (
              <>
                <div className="flex justify-end items-center gap-2 mb-2 min-h-[20px]">
                  {confirmClear ? (
                    <>
                      <span className="text-xs text-[var(--text-muted)]">Clear cart?</span>
                      <button
                        onClick={() => { clear(); setConfirmClear(false); }}
                        className="text-xs px-2 py-0.5 rounded border border-red-500/40 bg-red-500/10 text-[#f87171] hover:bg-red-500/20 uppercase tracking-wider font-semibold"
                      >
                        Yes
                      </button>
                      <button
                        onClick={() => setConfirmClear(false)}
                        className="text-xs px-2 py-0.5 rounded border border-[var(--border)] bg-white/[0.04] text-[var(--text-muted)] hover:bg-white/10 uppercase tracking-wider font-semibold"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setConfirmClear(true)}
                      className="text-xs text-[var(--text-dim)] hover:text-[#f87171] uppercase tracking-wider font-semibold"
                    >
                      Clear cart
                    </button>
                  )}
                </div>
                <ul className="flex flex-col gap-3">
                  {items.map((i) => (
                  <li key={i.productId} className="flex gap-3 p-3 rounded-xl bg-[var(--bg-3)] border border-[var(--border)]">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold truncate">{i.name}</p>
                      <p className="text-sm brand-text font-bold mt-0.5">{format(i.price)}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          onClick={() => setQty(i.productId, i.quantity - 1)}
                          className="w-7 h-7 rounded bg-white/5 border border-[var(--border)] hover:bg-white/10 text-sm"
                          aria-label="Decrease quantity"
                        >−</button>
                        <span className="text-sm w-6 text-center">{i.quantity}</span>
                        <button
                          onClick={() => setQty(i.productId, i.quantity + 1)}
                          className="w-7 h-7 rounded bg-white/5 border border-[var(--border)] hover:bg-white/10 text-sm"
                          aria-label="Increase quantity"
                        >+</button>
                        <button
                          onClick={() => remove(i.productId)}
                          className="ml-auto text-xs text-[var(--text-dim)] hover:text-[#f87171]"
                        >Remove</button>
                      </div>
                    </div>
                  </li>
                ))}
                </ul>
              </>
            )
          )}

          {view === "checkout" && (
            <div className="flex flex-col gap-4">
              <div className="rounded-xl bg-[var(--bg-3)] border border-[var(--border)] p-4">
                <p className="text-xs uppercase tracking-wider text-[var(--text-dim)] font-bold mb-2">Order summary</p>
                <ul className="flex flex-col gap-1 text-sm">
                  {items.map((i) => (
                    <li key={i.productId} className="flex justify-between gap-2">
                      <span className="truncate text-[var(--text-muted)]">{i.name} × {i.quantity}</span>
                      <span>{format(i.price * i.quantity)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">Pay with</span>
                <select
                  value={coin}
                  onChange={(e) => setCoin(e.target.value)}
                  disabled={submitting}
                  className="px-4 py-3 rounded-lg bg-[var(--bg-3)] border border-[var(--border-2)] text-[var(--text)] focus:outline-none focus:border-[var(--primary)]"
                >
                  {COINS.map((c) => (
                    <option key={c.code} value={c.code}>{c.name} ({c.symbol})</option>
                  ))}
                </select>
              </label>

              {err && <p className="text-sm text-[#f87171]">{err}</p>}
            </div>
          )}

          {view === "pay" && payment && (
            <div className="flex flex-col gap-4">
              <button
                type="button"
                onClick={() => { setPayment(null); setView("checkout"); }}
                className="self-start inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--primary)]"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                Back
              </button>
              {qrUrl && <img src={qrUrl} alt="payment QR" className="self-center rounded-lg bg-white p-2" />}
              <CopyField label={`Amount (${payment.payCurrency.toUpperCase()})`} value={String(payment.payAmount)} />
              <CopyField label="Wallet address" value={payment.payAddress} />
              <a
                href={`/shop/${payment.orderId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary text-sm py-2.5 text-center"
              >
                I have sent the payment →
              </a>
              <div className="text-xs text-[var(--text-muted)] flex flex-col gap-1">
                <p>🔄 Status updates live once you hit the button above.</p>
                <p>
                  By paying you agree to our{" "}
                  <a
                    href="https://deathbed.cc/terms-of-service"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "#60a5fa", textDecoration: "underline" }} className="hover:opacity-80"
                  >
                    Terms of Service
                  </a>
                  .
                </p>
              </div>
            </div>
          )}

          {view === "done" && (
            <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/40">
              <p className="font-bold text-emerald-400">✓ Payment confirmed!</p>
              <p className="text-sm text-[var(--text-muted)] mt-2">
                Your deliverable will appear on your order page shortly.
              </p>
              {payment && (
                <a href={`/order/${payment.orderId}`} className="inline-block mt-3 btn btn-primary text-sm">
                  View order
                </a>
              )}
            </div>
          )}

          {view === "failed" && (
            <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/40">
              <p className="font-bold text-red-400">Payment failed or expired.</p>
              <button onClick={reset} className="mt-3 btn btn-secondary text-sm">Back to cart</button>
            </div>
          )}
        </div>

        {/* Footer / actions */}
        {view === "cart" && items.length > 0 && (
          <footer className="border-t border-[var(--border)] p-5 flex flex-col gap-3">
            <div className="flex justify-between items-baseline">
              <span className="text-sm text-[var(--text-muted)]">Total</span>
              <span className="text-2xl font-extrabold brand-text">{format(total)}</span>
            </div>
            <button onClick={() => setView("checkout")} className="btn btn-primary w-full py-3">
              Checkout
            </button>
          </footer>
        )}

        {view === "checkout" && (
          <footer className="border-t border-[var(--border)] p-5 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-baseline">
                <span className="text-sm text-[var(--text-muted)]">Subtotal</span>
                <span className="text-base font-semibold">{format(total)}</span>
              </div>
              {coupon && (
                <div className="flex justify-between items-baseline">
                  <span className="text-xs text-[#4ade80]">Coupon ({coupon.code})</span>
                  <span className="text-xs text-[#4ade80]">−{format(coupon.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline">
                <span className="text-sm text-[var(--text-muted)]">Total</span>
                <span className="text-2xl font-extrabold brand-text">
                  {format(coupon ? coupon.finalTotal : total)}
                </span>
              </div>
            </div>
            <CouponInput
              subtotal={Math.round(total * 100) / 100}
              applied={coupon}
              onChange={setCoupon}
              disabled={submitting}
            />
            <label className="flex items-start gap-2 text-xs text-[var(--text-muted)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={tosAccepted}
                onChange={(e) => setTosAccepted(e.target.checked)}
                disabled={submitting}
                className="mt-0.5 w-4 h-4 accent-[var(--primary)] cursor-pointer"
              />
              <span>
                I have read and understood deathbed's{" "}
                <a
                  href="https://deathbed.cc/terms-of-service"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#60a5fa", textDecoration: "underline" }} className="hover:opacity-80"
                >
                  Terms of Service
                </a>
                .
              </span>
            </label>
            <div className="flex gap-2">
              <button onClick={() => setView("cart")} disabled={submitting} className="btn btn-secondary flex-1 py-3">
                Back
              </button>
              <button onClick={startCheckout} disabled={submitting || !tosAccepted} className="btn btn-primary flex-[2] py-3 disabled:opacity-50">
                {submitting ? "Creating invoice…" : "Generate Payment"}
              </button>
            </div>
          </footer>
        )}
      </aside>
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">{label}</p>
      <div className="flex gap-2 items-center">
        <code className="flex-1 px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs break-all">{value}</code>
        <button
          onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="px-3 py-2 rounded-lg bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-[var(--primary)] text-xs font-semibold hover:bg-[var(--primary)]/20"
        >
          {copied ? "✓" : "Copy"}
        </button>
      </div>
    </div>
  );
}
