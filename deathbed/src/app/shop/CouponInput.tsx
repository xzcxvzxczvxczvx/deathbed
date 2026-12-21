"use client";

import { useState } from "react";

export type AppliedCoupon = {
  code: string;
  discountAmount: number;
  finalTotal: number;
  // Carried back from /api/coupon/validate so the strip can label the
  // discount as a percentage when that's what the coupon is.
  discountType?: "percent" | "fixed";
  discountValue?: number;
};

// Single small "got a coupon?" strip we drop under every Buy / Add-to-cart
// row. Owns its own apply/clear UX; the parent only needs to give us the
// current subtotal and react to the applied state via onChange.
export default function CouponInput({
  subtotal,
  applied,
  onChange,
  disabled,
}: {
  subtotal: number;
  applied: AppliedCoupon | null;
  onChange: (c: AppliedCoupon | null) => void;
  disabled?: boolean;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function apply() {
    const trimmed = code.trim();
    if (!trimmed || busy || disabled) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/coupon/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: trimmed, subtotal }),
      });
      const j = await r.json();
      if (!j?.valid) {
        setErr(j?.reason ?? "Code rejected.");
        return;
      }
      onChange({
        code: j.code,
        discountAmount: j.discountAmount,
        finalTotal: j.finalTotal,
        discountType: j.discountType,
        discountValue: j.discountValue,
      });
      setCode("");
    } catch {
      setErr("Couldn't check that code. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    onChange(null);
    setErr(null);
  }

  if (applied) {
    const discountLabel =
      applied.discountType === "percent" && applied.discountValue != null
        ? `${Number(applied.discountValue)}% off`
        : `−$${applied.discountAmount.toFixed(2)}`;
    return (
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-[#4ade80]/40 bg-[#4ade80]/5 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[var(--text-dim)] line-through font-mono">${subtotal.toFixed(2)}</span>
          <span className="text-[#4ade80] font-bold font-mono text-sm">${applied.finalTotal.toFixed(2)}</span>
          <span className="text-[#4ade80] font-semibold">
            ({discountLabel})
          </span>
          <span className="text-[var(--text-dim)]">·</span>
          <span className="font-mono text-[var(--text-muted)]">{applied.code.toUpperCase()}</span>
        </div>
        <button
          type="button"
          onClick={clear}
          disabled={disabled}
          className="text-[var(--text-dim)] hover:text-[#f87171] text-xs px-1"
          title="Remove coupon"
        >
          ×
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={code}
          onChange={(e) => { setCode(e.target.value); if (err) setErr(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } }}
          placeholder="Coupon code"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={busy || disabled}
          className="flex-1 px-3 py-2 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text)] uppercase tracking-wider focus:outline-none focus:border-[var(--primary)]/60 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={apply}
          disabled={!code.trim() || busy || disabled}
          className="px-3 py-2 rounded-md border border-[var(--border)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--primary)]/40 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {busy ? "…" : "Apply"}
        </button>
      </div>
      {err && <div className="text-[11px] text-[#f87171]">{err}</div>}
    </div>
  );
}
