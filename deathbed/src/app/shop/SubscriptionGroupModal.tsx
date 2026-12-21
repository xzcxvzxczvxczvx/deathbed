"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Product } from "@/db/schema";
import AddToCartButton from "./AddToCartButton";
import BuyButton from "./BuyButton";
import CouponInput, { type AppliedCoupon } from "./CouponInput";
import { useCurrency } from "../CurrencyContext";

function durationLabel(variant: Product): string {
  // Names follow "Brand · <duration>" — pull the part after the last "·".
  const parts = variant.name.split("·");
  return (parts[parts.length - 1] ?? variant.name).trim();
}

export default function SubscriptionGroupModal({
  groupName,
  imageUrl,
  variants,
  onClose,
}: {
  groupName: string;
  imageUrl: string | null;
  variants: Product[];
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<Product | null>(null);
  const [sharedQty, setSharedQty] = useState(1);
  const [buyActive, setBuyActive] = useState(false);
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  useEffect(() => { setCoupon(null); }, [sharedQty]);
  const { format } = useCurrency();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (picked) setPicked(null);
      else onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, picked]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full my-auto bg-[var(--bg-2)] border border-[var(--border-2)] rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.6)] overflow-hidden max-w-[260px] max-h-[80vh] overflow-y-auto sm:max-w-[760px] sm:max-h-none sm:overflow-hidden"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 w-8 h-8 inline-flex items-center justify-center rounded-full bg-black/40 text-[var(--text)] hover:bg-black/60 text-lg leading-none"
        >
          ×
        </button>

        <div className="grid gap-0 items-stretch sm:grid-cols-2">
          {/* Image */}
          <div className="relative w-full flex items-center justify-center overflow-hidden aspect-[2/1] sm:aspect-auto sm:min-h-full bg-gradient-to-br from-[rgb(46_119_176/0.12)] to-[rgb(152_200_237/0.04)]">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt={groupName}
                className="h-[55%] w-[70%] object-contain opacity-90"
              />
            ) : (
              <span className="text-6xl text-[var(--primary)] opacity-30">◆</span>
            )}
          </div>

          {/* Content */}
          <div className="flex flex-col gap-1.5 p-2.5 sm:gap-4 sm:p-6">
            {picked == null ? (
              <>
                <h2 className="text-[0.85rem] sm:text-3xl font-extrabold tracking-tight leading-tight">
                  {groupName}
                </h2>
                <p className="text-[0.6rem] sm:text-sm text-[var(--text-muted)] leading-snug">
                  Choose a duration to continue.
                </p>
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2 mt-1 sm:mt-2">
                  {variants.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setPicked(v)}
                      className="text-left rounded-xl border border-[var(--border)] bg-white/[0.03] hover:bg-[rgb(152_200_237/0.08)] hover:border-[rgb(152_200_237/0.40)] transition-colors px-2.5 py-2 sm:px-3.5 sm:py-3 cursor-pointer"
                    >
                      <div className="text-[0.62rem] sm:text-sm font-bold text-[var(--text)]">
                        {durationLabel(v)}
                      </div>
                      <div className="text-[0.7rem] sm:text-lg font-extrabold brand-text mt-0.5">
                        {format(Number(v.price))}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <button
                  onClick={() => setPicked(null)}
                  className="self-start text-[0.6rem] sm:text-xs text-[var(--text-muted)] hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-1"
                >
                  <span aria-hidden>←</span> Back
                </button>
                <h2 className="text-[0.85rem] sm:text-3xl font-extrabold tracking-tight leading-tight">
                  {picked.name}
                </h2>
                {picked.description && (
                  <p className="text-[0.6rem] sm:text-sm text-[var(--text-muted)] leading-snug">
                    {picked.description}
                  </p>
                )}
                <div className="flex items-baseline gap-1.5 sm:gap-3 flex-wrap">
                  <span className="text-sm sm:text-3xl font-black brand-text">
                    {format(Number(picked.price))}
                  </span>
                  {picked.originalPrice && (
                    <span className="text-[0.6rem] sm:text-sm text-[var(--text-dim)] line-through">
                      {format(Number(picked.originalPrice))}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  {picked.inStock ? (
                    <span className="text-[0.65rem] font-bold uppercase tracking-wider px-2 py-1 rounded bg-green-500/15 text-[#4ade80] border border-green-500/25">
                      In Stock
                    </span>
                  ) : (
                    <span className="text-[0.65rem] font-bold uppercase tracking-wider px-2 py-1 rounded bg-red-500/15 text-[#f87171] border border-red-500/25">
                      Out of Stock
                    </span>
                  )}
                  <a
                    href="https://deathbed.cc/terms-of-service"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "#60a5fa", textDecoration: "underline" }}
                    className="text-xs font-semibold"
                  >
                    Terms of Service
                  </a>
                </div>
                {picked.inStock && (() => {
                  const subtotal = Math.round(Number(picked.price) * sharedQty * 100) / 100;
                  return (
                  <>
                    {!buyActive && (
                      <AddToCartButton
                        productId={picked.id}
                        name={picked.name}
                        price={Number(picked.price)}
                        qty={sharedQty}
                        setQty={setSharedQty}
                      />
                    )}
                    <div className="flex items-baseline justify-between border-t border-[var(--border)] pt-3">
                      <span className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Total</span>
                      <span className="inline-flex items-baseline gap-2">
                        {coupon && (
                          <>
                            <span className="text-sm text-[var(--text-dim)] line-through font-mono">${subtotal.toFixed(2)}</span>
                            <span className="text-[10px] uppercase tracking-wider text-[#4ade80] font-bold">
                              {coupon.discountType === "percent" && coupon.discountValue != null
                                ? `${Number(coupon.discountValue)}% off`
                                : `−$${coupon.discountAmount.toFixed(2)}`}
                            </span>
                          </>
                        )}
                        <span className="text-2xl font-black brand-text">${(coupon?.finalTotal ?? subtotal).toFixed(2)}</span>
                      </span>
                    </div>
                    {!buyActive && (
                      <CouponInput
                        subtotal={subtotal}
                        applied={coupon}
                        onChange={setCoupon}
                      />
                    )}
                    <BuyButton
                      productId={picked.id}
                      quantity={sharedQty}
                      couponCode={coupon?.code ?? null}
                      onActiveChange={setBuyActive}
                    />
                  </>
                  );
                })()}
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
