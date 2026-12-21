"use client";

import { useMemo, useState } from "react";
import CheckoutOverlay from "./CheckoutOverlay";
import { useCart } from "../../cart/CartContext";

const RANKS = [
  "Iron",
  "Bronze",
  "Silver",
  "Gold",
  "Platinum",
  "Diamond",
  "Ascendant",
  "Immortal",
] as const;
type Rank = (typeof RANKS)[number];

const RANK_ICONS: Record<Rank, string> = {
  Iron: "/ranks/valorant/iron.png",
  Bronze: "/ranks/valorant/bronze.png",
  Silver: "/ranks/valorant/silver.png",
  Gold: "/ranks/valorant/gold.png",
  Platinum: "/ranks/valorant/platinum.png",
  Diamond: "/ranks/valorant/diamond.png",
  Ascendant: "/ranks/valorant/ascendant.png",
  Immortal: "/ranks/valorant/immortal.png",
};
const DIVS = [1, 2, 3] as const;

// per-division-step price (cost to advance ONE division within or out of this rank)
const PRICES: Record<Rank, [number, number, number]> = {
  Iron: [6, 6, 6],
  Bronze: [6, 6, 6],
  Silver: [6, 6, 6],
  Gold: [6, 6, 6],
  Platinum: [6.25, 7.5, 9],
  Diamond: [11, 13.5, 16.5],
  Ascendant: [20, 24.5, 29.5],
  Immortal: [35.5, 42.5, 50],
};

const ADDONS = [
  { id: "live", label: "Live Streaming", pct: 0.15 },
  { id: "balanced", label: "Balanced Performance", pct: 0.10 },
  { id: "express", label: "Express Priority", pct: 0.25 },
] as const;

function rankIndex(r: Rank, d: number) {
  return RANKS.indexOf(r) * 3 + (d - 1);
}

function computeCost(
  curR: Rank,
  curD: number,
  tgtR: Rank,
  tgtD: number,
): number {
  const curI = rankIndex(curR, curD);
  const tgtI = rankIndex(tgtR, tgtD);
  if (tgtI <= curI) return 0;
  let total = 0;
  for (let i = curI; i < tgtI; i++) {
    const r = RANKS[Math.floor(i / 3)];
    const d = (i % 3) + 1;
    total += PRICES[r][d - 1];
  }
  return total;
}

export default function ValorantBoostCalculator({
  productId,
}: {
  productId: string;
}) {
  const [curR, setCurR] = useState<Rank>("Iron");
  const [curD, setCurD] = useState<number>(1);
  const [tgtR, setTgtR] = useState<Rank>("Gold");
  const [tgtD, setTgtD] = useState<number>(1);
  const [mode, setMode] = useState<"solo" | "duo">("duo");
  const [addons, setAddons] = useState<Set<string>>(new Set());
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const { add } = useCart();

  const base = useMemo(
    () => computeCost(curR, curD, tgtR, tgtD),
    [curR, curD, tgtR, tgtD],
  );
  const modeMult = mode === "solo" ? 0.85 : 1;
  const addonMult =
    1 +
    ADDONS.filter((a) => addons.has(a.id)).reduce((s, a) => s + a.pct, 0);
  const total = base * modeMult * addonMult;
  const invalid = base <= 0;

  const toggleAddon = (id: string) => {
    setAddons((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      {/* Configuration */}
      <div className="space-y-6">
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Current Rank
          </h2>
          <RankPicker rank={curR} div={curD} setRank={setCurR} setDiv={setCurD} />
        </section>
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Target Rank
          </h2>
          <RankPicker rank={tgtR} div={tgtD} setRank={setTgtR} setDiv={setTgtD} />
        </section>
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Mode
          </h2>
          <div className="flex gap-2">
            <ModePill active={mode === "duo"} onClick={() => setMode("duo")}>
              Duo · full price
            </ModePill>
            <ModePill active={mode === "solo"} onClick={() => setMode("solo")}>
              Solo · −15%
            </ModePill>
          </div>
        </section>
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Add-ons
          </h2>
          <div className="grid sm:grid-cols-3 gap-2">
            {ADDONS.map((a) => (
              <button
                key={a.id}
                onClick={() => toggleAddon(a.id)}
                className={`p-3 rounded-xl border text-left transition-all ${
                  addons.has(a.id)
                    ? "bg-[rgb(46_119_176/0.18)] border-[rgb(152_200_237/0.45)] text-[var(--primary)]"
                    : "bg-[var(--bg-3)] border-[var(--border)] text-[var(--text-muted)] hover:border-[rgb(152_200_237/0.30)]"
                }`}
              >
                <div className="text-xs font-bold uppercase tracking-wider">
                  +{Math.round(a.pct * 100)}%
                </div>
                <div className="text-sm">{a.label}</div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Summary */}
      <aside className="bg-[var(--bg-3)] border border-[var(--border-2)] rounded-2xl p-6 h-fit sticky top-6 space-y-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">From</div>
          <div className="text-base font-bold">
            {curR} {curD}
          </div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">To</div>
          <div className="text-base font-bold">
            {tgtR} {tgtD}
          </div>
        </div>
        <div className="border-t border-[var(--border)] pt-4 space-y-1.5 text-sm">
          <Row label="Base" value={`$${base.toFixed(2)}`} />
          <Row
            label={`Mode (${mode})`}
            value={mode === "solo" ? "×0.85" : "×1.00"}
          />
          {Array.from(addons).map((id) => {
            const a = ADDONS.find((x) => x.id === id);
            if (!a) return null;
            return (
              <Row
                key={id}
                label={a.label}
                value={`+${Math.round(a.pct * 100)}%`}
              />
            );
          })}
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
            const addonsList = Array.from(addons);
            const lineId = `${productId}::${curR}${curD}-${tgtR}${tgtD}-${mode}-${addonsList.join(",")}`;
            const addonSuffix = addonsList.length > 0 ? ` · ${addonsList.join(", ")}` : "";
            add(
              {
                productId: lineId,
                name: `Valorant Boost · ${curR} ${curD} → ${tgtR} ${tgtD} · ${mode}${addonSuffix}`,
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
          productName="Valorant Rank Boost"
          amount={total}
          boost={{
            game: "valorant",
            from: `${curR} ${curD}`,
            to: `${tgtR} ${tgtD}`,
            mode,
            addons: Array.from(addons),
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
  setRank,
  setDiv,
}: {
  rank: Rank;
  div: number;
  setRank: (r: Rank) => void;
  setDiv: (d: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
        {RANKS.map((r) => (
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
      <div className="flex gap-1.5">
        {DIVS.map((d) => (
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
    </div>
  );
}

function ModePill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-semibold border transition-all ${
        active
          ? "bg-gradient-to-br from-[rgb(46_119_176/0.25)] to-[rgb(152_200_237/0.15)] border-[rgb(152_200_237/0.40)] text-[var(--primary)]"
          : "bg-white/[0.04] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--primary)]"
      }`}
    >
      {children}
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-baseline">
      <span className="text-[var(--text-muted)]">{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}
