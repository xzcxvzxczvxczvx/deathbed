"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { Product } from "@/db/schema";
import AddToCartButton from "./AddToCartButton";
import BuyButton from "./BuyButton";
import CouponInput, { type AppliedCoupon } from "./CouponInput";
import HeroSnapshot from "./HeroSnapshot";
import { useCurrency } from "../CurrencyContext";

type Review = { stars: number; date: string; product: string; body: string };

function fmtDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function ProductInfoTabs({ productName, description }: { productName: string; description: string | null }) {
  const [tab, setTab] = useState<"description" | "reviews">("description");
  const [allReviews, setAllReviews] = useState<Review[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/reviews", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!alive || !Array.isArray(j?.reviews)) return;
        type Api = { stars: number; body: string; product: string; createdAt: string };
        const mapped: Review[] = (j.reviews as Api[]).map((r) => ({
          stars: r.stars,
          body: r.body,
          product: r.product,
          date: typeof r.createdAt === "string" ? r.createdAt.slice(0, 10) : "",
        }));
        setAllReviews(mapped);
      })
      .catch(() => { if (alive) setAllReviews([]); });
    return () => { alive = false; };
  }, []);

  const reviews = useMemo(() => {
    if (!allReviews) return [];
    const lowerName = productName.toLowerCase();
    const firstWord = lowerName.split(/[\s·]+/)[0];
    return allReviews.filter((r) => firstWord && r.product.toLowerCase().includes(firstWord));
  }, [allReviews, productName]);

  const loading = allReviews === null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={() => setTab("description")}
          className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors ${
            tab === "description"
              ? "text-[var(--primary)] border-[var(--primary)]"
              : "text-[var(--text-muted)] border-transparent hover:text-[var(--text)]"
          }`}
        >
          Description
        </button>
        <button
          type="button"
          onClick={() => setTab("reviews")}
          className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors ${
            tab === "reviews"
              ? "text-[var(--primary)] border-[var(--primary)]"
              : "text-[var(--text-muted)] border-transparent hover:text-[var(--text)]"
          }`}
        >
          Reviews
        </button>
      </div>
      {tab === "description" ? (
        <p className="text-[0.65rem] sm:text-sm text-[var(--text-muted)] leading-snug max-h-[140px] overflow-y-auto pr-1">
          {description || "No description available."}
        </p>
      ) : (
        <div className="flex flex-col gap-2 max-h-[140px] overflow-y-auto pr-1">
          {loading && (
            <p className="text-[0.65rem] sm:text-xs text-[var(--text-dim)] italic py-2">
              Loading reviews…
            </p>
          )}
          {!loading && reviews.length === 0 && (
            <p className="text-[0.65rem] sm:text-xs text-[var(--text-dim)] italic py-2">
              No reviews yet for this product.
            </p>
          )}
          {reviews.map((r, i) => (
            <div key={i} className="bg-[var(--bg-3)]/70 border border-[var(--border)] rounded-lg px-3 py-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[0.65rem] tracking-wider text-[var(--primary)]">
                  {"★".repeat(r.stars)}<span className="text-[var(--text-dim)]">{"★".repeat(5 - r.stars)}</span>
                </span>
                <span className="text-[0.55rem] text-[var(--text-dim)] font-mono">{fmtDate(r.date)}</span>
              </div>
              <p className="text-[0.65rem] sm:text-xs text-[var(--text)] leading-snug">{r.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProductModal({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const { format } = useCurrency();
  // Close on Escape; lock body scroll while open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const isBrandLogo = !!product.imageUrl && !product.imageUrl.includes("steamstatic.com");
  const isServerBoost = product.categoryId === "server-boosts";

  // SSR-safe: only mount portal target on the client.
  const [mounted, setMounted] = useState(false);
  // Shared qty between AddToCartButton and BuyButton — picker on add-to-cart
  // drives both, so the direct-buy path can't silently fall back to 1.
  const [sharedQty, setSharedQty] = useState(1);
  // Hide Add to Cart once the BuyButton enters the QR / payment screen.
  const [buyActive, setBuyActive] = useState(false);
  // Coupon state lives in the modal so the input can sit between Add-to-cart
  // and Buy. Cleared whenever qty changes so the previewed discount can't
  // drift from the actual order total.
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  useEffect(() => { setCoupon(null); }, [sharedQty]);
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
        className={`relative w-full my-auto bg-[var(--bg-2)] border border-[var(--border-2)] rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.6)] overflow-hidden max-w-[260px] max-h-[80vh] overflow-y-auto ${
          isBrandLogo ? "sm:max-w-[760px] sm:max-h-none sm:overflow-hidden" : "sm:max-w-[560px] sm:max-h-none sm:overflow-hidden"
        }`}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 w-8 h-8 inline-flex items-center justify-center rounded-full bg-black/40 text-[var(--text)] hover:bg-black/60 text-lg leading-none"
        >
          ×
        </button>

        <div className={`grid gap-0 items-stretch ${isBrandLogo ? "sm:grid-cols-2" : "grid-cols-1"}`}>
          <div
            className={`relative w-full flex items-center justify-center overflow-hidden ${
              isServerBoost
                ? "aspect-[460/300] sm:aspect-auto sm:min-h-full bg-[var(--bg)]"
                : isBrandLogo
                ? "aspect-[2/1] sm:aspect-auto sm:min-h-full bg-gradient-to-br from-[rgb(46_119_176/0.12)] to-[rgb(152_200_237/0.04)]"
                : "aspect-[460/215] bg-black"
            }`}
          >
            {isServerBoost ? (
              <div className="hero-snap-wrap"><HeroSnapshot /></div>
            ) : product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt={product.name}
                className={
                  isBrandLogo
                    ? "h-[55%] w-[70%] object-contain opacity-90"
                    : "w-full h-full object-contain"
                }
              />
            ) : (
              <span className="text-6xl text-[var(--primary)] opacity-30">◆</span>
            )}
          </div>

          <div className="flex flex-col gap-1.5 p-2.5 sm:gap-4 sm:p-6">
            <h2 className="text-[0.85rem] sm:text-3xl font-extrabold tracking-tight leading-tight">
              {product.name}
            </h2>
            <ProductInfoTabs productName={product.name} description={product.description ?? null} />
            <div className="flex items-baseline gap-1.5 sm:gap-3 flex-wrap">
              <span className="text-sm sm:text-3xl font-black brand-text">
                {format(Number(product.price))}
              </span>
              {product.originalPrice && (
                <span className="text-[0.6rem] sm:text-sm text-[var(--text-dim)] line-through">
                  {format(Number(product.originalPrice))}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              {product.inStock ? (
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

            {product.inStock && (() => {
              const subtotal = Math.round(Number(product.price) * sharedQty * 100) / 100;
              return (
              <>
                {!buyActive && (
                  <AddToCartButton
                    productId={product.id}
                    name={product.name}
                    price={Number(product.price)}
                    qty={sharedQty}
                    setQty={setSharedQty}
                  />
                )}
                {/* Total line stays visible all the way through the QR step
                    so the discounted price is never lost from the user's
                    view. Coupon strip is only shown until they click Buy. */}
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
                  productId={product.id}
                  requiresInvite={isServerBoost}
                  quantity={sharedQty}
                  couponCode={coupon?.code ?? null}
                  onActiveChange={setBuyActive}
                />
              </>
              );
            })()}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
