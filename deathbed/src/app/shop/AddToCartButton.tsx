"use client";

import { useState } from "react";
import { useCart } from "../cart/CartContext";

export default function AddToCartButton({
  productId,
  name,
  price,
  qty: qtyProp,
  setQty: setQtyProp,
}: {
  productId: string;
  name: string;
  price: number;
  // Optional controlled qty — when present, this component shares state with
  // a parent (e.g. ProductModal) so BuyButton sees the same number.
  qty?: number;
  setQty?: (n: number) => void;
}) {
  const { add } = useCart();
  const [qtyLocal, setQtyLocal] = useState(1);
  const qty = qtyProp ?? qtyLocal;
  const setQty = (n: number) => {
    if (setQtyProp) setQtyProp(n);
    else setQtyLocal(n);
  };

  const dec = () => setQty(Math.max(1, qty - 1));
  const inc = () => setQty(Math.min(99, qty + 1));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <span className="text-sm text-[var(--text-muted)]">Quantity</span>
        <div className="inline-flex items-center rounded-lg border border-[var(--border-2)] bg-[var(--bg-3)] overflow-hidden">
          <button
            type="button"
            onClick={dec}
            aria-label="Decrease quantity"
            className="px-3 py-2 text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-40 disabled:cursor-not-allowed"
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
            className="w-12 text-center bg-transparent text-[var(--text)] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="button"
            onClick={inc}
            aria-label="Increase quantity"
            className="px-3 py-2 text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-40 disabled:cursor-not-allowed"
            disabled={qty >= 99}
          >
            +
          </button>
        </div>
      </div>
      <button
        onClick={() => add({ productId, name, price }, qty)}
        className="btn btn-secondary text-base py-3"
      >
        Add to Cart
      </button>
    </div>
  );
}
