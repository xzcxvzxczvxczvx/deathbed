"use client";

import { useMemo, useState } from "react";
import CheckoutOverlay from "./CheckoutOverlay";
import { useCart } from "../../cart/CartContext";

const RANKS = [
  "Bronze",
  "Silver",
  "Gold",
  "Platinum",
  "Diamond",
  "Grandmaster",
  "Celestial",
] as const;
type Rank = (typeof RANKS)[number];

const RANK_ICONS: Record<Rank | "Eternity", string> = {
  Bronze: "/ranks/rivals/bronze.png",
  Silver: "/ranks/rivals/silver.png",
  Gold: "/ranks/rivals/gold.png",
  Platinum: "/ranks/rivals/platinum.png",
  Diamond: "/ranks/rivals/diamond.png",
  Grandmaster: "/ranks/rivals/grandmaster.png",
  Celestial: "/ranks/rivals/celestial.png",
  Eternity: "/ranks/rivals/eternity.png",
};

// Per-rank step prices (already 25% off boostingmarket).
// Each rank has 3 steps:
//   [0] = Div 3 → Div 2
//   [1] = Div 2 → Div 1
//   [2] = Div 1 → next rank's Div 3 (or Eternity if Celestial)
// Per-rank totals match boostingmarket × 0.75:
//   Bronze 5.02, Silver 6.20, Gold 7.95, Platinum 13.39,
//   Diamond 31.73, Grandmaster 49.61, Celestial 120.54.
// Distributed within a rank with progressive weights (.30 / .33 / .37).
const PRICES: Record<Rank, [number, number, number]> = {
  Bronze: [1.51, 1.66, 1.86],
  Silver: [1.86, 2.05, 2.29],
  Gold: [2.39, 2.62, 2.94],
  Platinum: [4.02, 4.42, 4.95],
  Diamond: [9.52, 10.47, 11.74],
  Grandmaster: [14.88, 16.37, 18.36],
  Celestial: [36.16, 39.78, 44.60],
};

// global index: rank × 3 + (3 - div). Eternity = ETERNITY_IDX.
const ETERNITY_IDX = RANKS.length * 3;

function indexOf(r: Rank | "Eternity", d: number | null): number {
  if (r === "Eternity") return ETERNITY_IDX;
  return RANKS.indexOf(r) * 3 + (3 - (d as number));
}

function computeCost(
  curR: Rank | "Eternity",
  curD: number | null,
  tgtR: Rank | "Eternity",
  tgtD: number | null,
) {
  const a = indexOf(curR, curD);
  const b = indexOf(tgtR, tgtD);
  if (b <= a) return 0;
  let total = 0;
  for (let k = a; k < b; k++) {
    if (k >= ETERNITY_IDX) break;
    const rIdx = Math.floor(k / 3);
    const stepInRank = k % 3;
    total += PRICES[RANKS[rIdx]][stepInRank];
  }
  return total;
}

export default function MarvelRivalsBoostCalculator({
  productId,
}: {
  productId: string;
}) {
  const [curR, setCurR] = useState<Rank | "Eternity">("Bronze");
  const [curD, setCurD] = useState<number | null>(3);
  const [tgtR, setTgtR] = useState<Rank | "Eternity">("Diamond");
  const [tgtD, setTgtD] = useState<number | null>(3);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const { add } = useCart();

  const total = useMemo(
    () => computeCost(curR, curD, tgtR, tgtD),
    [curR, curD, tgtR, tgtD],
  );
  const invalid = total <= 0;

  const setRank = (which: "cur" | "tgt", r: Rank | "Eternity") => {
    if (which === "cur") {
      setCurR(r);
      setCurD(r === "Eternity" ? null : 3);
    } else {
      setTgtR(r);
      setTgtD(r === "Eternity" ? null : 1);
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Current Rank
          </h2>
          <RankPicker
            rank={curR}
            div={curD}
            allowEternity={false}
            setRank={(r) => setRank("cur", r)}
            setDiv={setCurD}
          />
        </section>
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Target Rank
          </h2>
          <RankPicker
            rank={tgtR}
            div={tgtD}
            allowEternity={true}
            setRank={(r) => setRank("tgt", r)}
            setDiv={setTgtD}
          />
        </section>
      </div>

      <aside className="bg-[var(--bg-3)] border border-[var(--border-2)] rounded-2xl p-6 h-fit sticky top-6 space-y-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">From</div>
          <div className="text-base font-bold">
            {curR}
            {curD ? ` ${curD}` : ""}
          </div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">To</div>
          <div className="text-base font-bold">
            {tgtR}
            {tgtD ? ` ${tgtD}` : ""}
          </div>
        </div>
        <div className="border-t border-[var(--border)] pt-4">
          <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Total</div>
          <div className="text-3xl font-extrabold brand-text">
            ${total.toFixed(2)}
          </div>
          {invalid && (
            <div className="text-xs text-[#f87171] mt-1">
              target must be above current
            </div>
          )}
        </div>
        <button
          disabled={invalid}
          onClick={() => setCheckoutOpen(true)}
          className="w-full px-4 py-3 rounded-xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-dk)] text-white font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-95 transition-opacity"
        >
          Continue to Checkout
        </button>
        <button
          disabled={invalid}
          onClick={() => {
            const from = `${curR}${curD ? " " + curD : ""}`;
            const to = `${tgtR}${tgtD ? " " + tgtD : ""}`;
            const lineId = `${productId}::${from}-${to}`;
            add(
              {
                productId: lineId,
                name: `Marvel Rivals Boost · ${from} → ${to}`,
                price: Number(total.toFixed(2)),
              },
              1,
            );
            setAdded(true);
            setTimeout(() => setAdded(false), 1500);
          }}
          className="w-full mt-2 px-4 py-3 rounded-xl bg-white/[0.04] border border-[var(--border-2)] text-[var(--primary)] font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[rgb(152_200_237/0.10)] transition-colors"
        >
          {added ? "✓ Added to Cart" : "Add to Cart"}
        </button>
      </aside>
      {checkoutOpen && (
        <CheckoutOverlay
          productId={productId}
          productName="Marvel Rivals Rank Boost"
          amount={total}
          boost={{
            game: "rivals",
            from: `${curR}${curD ? " " + curD : ""}`,
            to: `${tgtR}${tgtD ? " " + tgtD : ""}`,
          }}
          onClose={() => setCheckoutOpen(false)}
        />
      )}
    </div>
  );
}

function RankPicker({
  rank,
  div,
  allowEternity,
  setRank,
  setDiv,
}: {
  rank: Rank | "Eternity";
  div: number | null;
  allowEternity: boolean;
  setRank: (r: Rank | "Eternity") => void;
  setDiv: (d: number) => void;
}) {
  const options: (Rank | "Eternity")[] = allowEternity
    ? [...RANKS, "Eternity"]
    : [...RANKS];
  return (
    <div className="space-y-2">
      <div className={`grid gap-1.5 grid-cols-4 ${allowEternity ? "sm:grid-cols-8" : "sm:grid-cols-7"}`}>
        {options.map((r) => (
          <button
            key={r}
            onClick={() => setRank(r)}
            className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-all ${
              rank === r
                ? "bg-gradient-to-br from-[rgb(46_119_176/0.25)] to-[rgb(152_200_237/0.15)] border-[rgb(152_200_237/0.50)] text-[var(--primary)]"
                : "bg-white/[0.04] border-[var(--border)] text-[var(--text-muted)] hover:border-[rgb(152_200_237/0.30)] hover:text-[var(--primary)]"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={RANK_ICONS[r]}
              alt={r}
              className="w-10 h-10 object-contain"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
            />
            <span className="text-[0.65rem] font-semibold uppercase tracking-wider">{r}</span>
          </button>
        ))}
      </div>
      {rank !== "Eternity" && (
        <div className="flex gap-1.5">
          {[3, 2, 1].map((d) => (
            <button
              key={d}
              onClick={() => setDiv(d)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                div === d
                  ? "bg-gradient-to-br from-[rgb(46_119_176/0.25)] to-[rgb(152_200_237/0.15)] border-[rgb(152_200_237/0.40)] text-[var(--primary)]"
                  : "bg-white/[0.04] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--primary)]"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
