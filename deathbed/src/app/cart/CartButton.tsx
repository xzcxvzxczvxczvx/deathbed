"use client";

import { useCart } from "./CartContext";

export default function CartButton({ className = "" }: { className?: string }) {
  const { count, open } = useCart();
  return (
    <button
      onClick={open}
      aria-label={`Open cart (${count} items)`}
      className={`nav-link relative inline-flex items-center ${className}`}
    >
      Cart
      {count > 0 && (
        <span className="absolute -top-1 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--primary)] text-[10px] font-bold text-black flex items-center justify-center">
          {count}
        </span>
      )}
    </button>
  );
}
