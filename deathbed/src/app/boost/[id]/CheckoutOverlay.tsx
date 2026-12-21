"use client";

import { useEffect, useState } from "react";
import BuyButton from "../../shop/BuyButton";
import CouponInput, { type AppliedCoupon } from "../../shop/CouponInput";

type BoostParams = {
  game: "valorant" | "rivals";
  from: string;
  to: string;
  mode?: string;
  addons?: string[];
};

export default function CheckoutOverlay({
  productId,
  productName,
  amount,
  boost,
  onClose,
}: {
  productId: string;
  productName: string;
  amount: number;
  boost: BoostParams;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const [qty, setQty] = useState(1);
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const dec = () => setQty((q) => Math.max(1, q - 1));
  const inc = () => setQty((q) => Math.min(99, q + 1));
  const lineTotal = amount * qty;
  useEffect(() => { setCoupon(null); }, [lineTotal]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[460px] my-auto bg-[var(--bg-2)] border border-[var(--border-2)] rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.6)] overflow-hidden"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 w-8 h-8 inline-flex items-center justify-center rounded-full bg-black/40 text-[var(--text)] hover:bg-black/60 text-lg leading-none"
        >
          ×
        </button>

        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div>
            <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
              Checkout
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight mt-1">
              {productName}
            </h2>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              {boost.from} → {boost.to}
              {boost.mode ? ` · ${boost.mode}` : ""}
              {boost.addons && boost.addons.length > 0
                ? ` · ${boost.addons.join(", ")}`
                : ""}
            </p>
          </div>
          <div className="flex items-center gap-3 border-t border-[var(--border)] pt-4">
            <span className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
              Quantity
            </span>
            <div className="inline-flex items-center rounded-lg border border-[var(--border-2)] bg-[var(--bg-3)] overflow-hidden ml-auto">
              <button
                type="button"
                onClick={dec}
                aria-label="Decrease quantity"
                className="px-3 py-1.5 text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-40 disabled:cursor-not-allowed"
                disabled={qty <= 1}
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={99}
                value={qty}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10);
                  setQty(Number.isFinite(n) ? Math.min(99, Math.max(1, n)) : 1);
                }}
                className="w-10 text-center bg-transparent text-[var(--text)] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                onClick={inc}
                aria-label="Increase quantity"
                className="px-3 py-1.5 text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-40 disabled:cursor-not-allowed"
                disabled={qty >= 99}
              >
                +
              </button>
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
              Total
            </span>
            <span className="ml-auto inline-flex items-baseline gap-2">
              {coupon && (
                <>
                  <span className="text-sm text-[var(--text-dim)] line-through font-mono">${lineTotal.toFixed(2)}</span>
                  <span className="text-[10px] uppercase tracking-wider text-[#4ade80] font-bold">
                    {coupon.discountType === "percent" && coupon.discountValue != null
                      ? `${Number(coupon.discountValue)}% off`
                      : `−$${coupon.discountAmount.toFixed(2)}`}
                  </span>
                </>
              )}
              <span className="text-2xl font-black brand-text">${(coupon?.finalTotal ?? lineTotal).toFixed(2)}</span>
            </span>
          </div>
          <CouponInput
            subtotal={Math.round(lineTotal * 100) / 100}
            applied={coupon}
            onChange={setCoupon}
          />
          <BuyButton productId={productId} boost={boost} quantity={qty} couponCode={coupon?.code ?? null} />
        </div>
      </div>
    </div>
  );
}
