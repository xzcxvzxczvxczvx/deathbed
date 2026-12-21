"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import BuyButton from "./BuyButton";
import CouponInput, { type AppliedCoupon } from "./CouponInput";
import { ProductInfoTabs } from "./ProductModal";

const BOOST_DESCRIPTIONS: Record<"valorant" | "rivals", { name: string; description: string }> = {
  valorant: {
    name: "Valorant Rank Boost",
    description:
      "Pick your current and target rank. Solo or Duo. Live streaming, balanced performance, and express priority add-ons available. Boosters are vetted, account safety is our top priority — VPN-matched logins, no third-party software, deliverable within 1–2 hours of payment.",
  },
  rivals: {
    name: "Marvel Rivals Rank Boost",
    description:
      "Pick your current and target rank — total is calculated automatically. Our boosters play on your account through a region-matched VPN, no third-party tools, and start within 1–2 hours of payment confirmation.",
  },
};

// ── Pricing tables (mirror server) ─────────────────────────
const VAL_RANKS = ["Iron","Bronze","Silver","Gold","Platinum","Diamond","Ascendant","Immortal"] as const;
type ValRank = (typeof VAL_RANKS)[number];
const VAL_PRICES: Record<ValRank, [number, number, number]> = {
  Iron: [6, 6, 6], Bronze: [6, 6, 6], Silver: [6, 6, 6], Gold: [6, 6, 6],
  Platinum: [6.25, 7.5, 9], Diamond: [11, 13.5, 16.5],
  Ascendant: [20, 24.5, 29.5], Immortal: [35.5, 42.5, 50],
};
const VAL_ADDONS = [
  { id: "live",     label: "Live Streaming",        pct: 0.15 },
  { id: "balanced", label: "Balanced Performance",  pct: 0.10 },
  { id: "express",  label: "Express Priority",      pct: 0.25 },
] as const;
const VAL_RANK_ICONS: Record<ValRank, string> = {
  Iron: "/ranks/valorant/iron.png", Bronze: "/ranks/valorant/bronze.png",
  Silver: "/ranks/valorant/silver.png", Gold: "/ranks/valorant/gold.png",
  Platinum: "/ranks/valorant/platinum.png", Diamond: "/ranks/valorant/diamond.png",
  Ascendant: "/ranks/valorant/ascendant.png", Immortal: "/ranks/valorant/immortal.png",
};

const RIV_RANKS = ["Bronze","Silver","Gold","Platinum","Diamond","Grandmaster","Celestial"] as const;
type RivRank = (typeof RIV_RANKS)[number];
const RIV_PRICES: Record<RivRank, [number, number, number]> = {
  Bronze: [1.51, 1.66, 1.86], Silver: [1.86, 2.05, 2.29], Gold: [2.39, 2.62, 2.94],
  Platinum: [4.02, 4.42, 4.95], Diamond: [9.52, 10.47, 11.74],
  Grandmaster: [14.88, 16.37, 18.36], Celestial: [36.16, 39.78, 44.60],
};
const RIV_ETERNITY_IDX = RIV_RANKS.length * 3;
// Rivals shares the same mode + addon shape as Valorant (mirror server).
const RIV_ADDONS = [
  { id: "live",     label: "Live Streaming",        pct: 0.15 },
  { id: "balanced", label: "Balanced Performance",  pct: 0.10 },
  { id: "express",  label: "Express Priority",      pct: 0.25 },
] as const;
const RIV_RANK_ICONS: Record<RivRank | "Eternity", string> = {
  Bronze: "/ranks/rivals/bronze.png", Silver: "/ranks/rivals/silver.png",
  Gold: "/ranks/rivals/gold.png", Platinum: "/ranks/rivals/platinum.png",
  Diamond: "/ranks/rivals/diamond.png", Grandmaster: "/ranks/rivals/grandmaster.png",
  Celestial: "/ranks/rivals/celestial.png", Eternity: "/ranks/rivals/eternity.png",
};

type Game = "valorant" | "rivals";

export default function BoostModal({
  game,
  productId,
  onClose,
}: {
  game: Game;
  productId: string;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  // Lock body scroll, close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  // Valorant state
  const [vCurR, setVCurR] = useState<ValRank>("Iron");
  const [vCurD, setVCurD] = useState<number>(1);
  const [vTgtR, setVTgtR] = useState<ValRank>("Gold");
  const [vTgtD, setVTgtD] = useState<number>(1);
  const [vMode, setVMode] = useState<"solo" | "duo">("duo");
  const [vAddons, setVAddons] = useState<Set<string>>(new Set());

  // Rivals state
  const [rCurR, setRCurR] = useState<RivRank | "Eternity">("Bronze");
  const [rCurD, setRCurD] = useState<number | null>(3);
  const [rTgtR, setRTgtR] = useState<RivRank | "Eternity">("Diamond");
  const [rTgtD, setRTgtD] = useState<number | null>(3);
  const [rMode, setRMode] = useState<"solo" | "duo">("duo");
  const [rAddons, setRAddons] = useState<Set<string>>(new Set());

  // Step state
  const numSteps = 3;
  const [step, setStep] = useState(0);

  // Compute total
  const valTotal = useMemo(() => {
    const fi = VAL_RANKS.indexOf(vCurR) * 3 + (vCurD - 1);
    const ti = VAL_RANKS.indexOf(vTgtR) * 3 + (vTgtD - 1);
    if (ti <= fi) return 0;
    let base = 0;
    for (let i = fi; i < ti; i++) {
      const r = VAL_RANKS[Math.floor(i / 3)];
      base += VAL_PRICES[r][i % 3];
    }
    const modeMult = vMode === "solo" ? 0.85 : 1;
    const addonMult = 1 + VAL_ADDONS.filter((a) => vAddons.has(a.id)).reduce((s, a) => s + a.pct, 0);
    return base * modeMult * addonMult;
  }, [vCurR, vCurD, vTgtR, vTgtD, vMode, vAddons]);

  const rivIndex = (r: RivRank | "Eternity", d: number | null) => {
    if (r === "Eternity") return RIV_ETERNITY_IDX;
    return RIV_RANKS.indexOf(r as RivRank) * 3 + (3 - (d as number));
  };
  const rivTotal = useMemo(() => {
    const fi = rivIndex(rCurR, rCurD);
    const ti = rivIndex(rTgtR, rTgtD);
    if (ti <= fi) return 0;
    let base = 0;
    for (let k = fi; k < ti; k++) {
      if (k >= RIV_ETERNITY_IDX) break;
      base += RIV_PRICES[RIV_RANKS[Math.floor(k / 3)]][k % 3];
    }
    const modeMult = rMode === "solo" ? 0.85 : 1;
    const addonMult = 1 + RIV_ADDONS.filter((a) => rAddons.has(a.id)).reduce((s, a) => s + a.pct, 0);
    return base * modeMult * addonMult;
  }, [rCurR, rCurD, rTgtR, rTgtD, rMode, rAddons]);

  const total = game === "valorant" ? valTotal : rivTotal;
  const invalid = total <= 0;

  // Checkout step state
  const [qty, setQty] = useState(1);
  const lineTotal = total * qty;

  const goNext = () => setStep((s) => Math.min(numSteps - 1, s + 1));
  const goPrev = () => setStep((s) => Math.max(0, s - 1));

  // Build payload for BuyButton on the last step
  const boostPayload =
    game === "valorant"
      ? {
          game: "valorant" as const,
          from: `${vCurR} ${vCurD}`,
          to: `${vTgtR} ${vTgtD}`,
          mode: vMode,
          addons: Array.from(vAddons),
        }
      : {
          game: "rivals" as const,
          from: `${rCurR}${rCurD ? " " + rCurD : ""}`,
          to: `${rTgtR}${rTgtD ? " " + rTgtD : ""}`,
          mode: rMode,
          addons: Array.from(rAddons),
        };

  if (!mounted) return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[820px] my-auto bg-[var(--bg-2)] border border-[var(--border-2)] rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.6)] overflow-hidden flex flex-col"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 w-8 h-8 inline-flex items-center justify-center rounded-full bg-black/40 hover:bg-black/60 text-lg leading-none"
        >
          ×
        </button>

        {/* Header */}
        <div className="px-6 pt-6 pb-2">
          <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
            {game === "valorant" ? "Valorant Rank Boost" : "Marvel Rivals Rank Boost"}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {step === 0 && "Current Rank"}
            {step === 1 && game === "valorant" && "Target Rank & Options"}
            {step === 1 && game === "rivals" && "Target Rank & Options"}
            {step === 2 && "Review & Checkout"}
          </h2>
        </div>

        {/* Body */}
        <div className="px-6 py-4 flex-1 max-h-[60vh] overflow-y-auto">
          {/* STEP 0: Current rank */}
          {step === 0 && game === "valorant" && (
            <ValRankSection
              label="Current rank"
              rank={vCurR}
              div={vCurD}
              setRank={setVCurR}
              setDiv={setVCurD}
            />
          )}
          {step === 0 && game === "rivals" && (
            <RivRankSection
              label="Current rank"
              rank={rCurR}
              div={rCurD}
              allowEternity={false}
              setRank={(r) => { setRCurR(r); setRCurD(r === "Eternity" ? null : 3); }}
              setDiv={setRCurD}
            />
          )}

          {/* STEP 1: Target rank (rivals) OR target+options (valorant has step 1 = target+options? no — split) */}
          {step === 1 && game === "valorant" && (
            <div className="space-y-6">
              <ValRankSection
                label="Target rank"
                rank={vTgtR}
                div={vTgtD}
                setRank={setVTgtR}
                setDiv={setVTgtD}
              />
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Mode</h3>
                <div className="flex gap-2">
                  <ModePill active={vMode === "duo"} onClick={() => setVMode("duo")}>
                    Duo · full price
                  </ModePill>
                  <ModePill active={vMode === "solo"} onClick={() => setVMode("solo")}>
                    Solo · −15%
                  </ModePill>
                </div>
              </div>
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Add-ons</h3>
                <div className="grid sm:grid-cols-3 gap-2">
                  {VAL_ADDONS.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => setVAddons((prev) => {
                        const next = new Set(prev);
                        if (next.has(a.id)) next.delete(a.id);
                        else next.add(a.id);
                        return next;
                      })}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        vAddons.has(a.id)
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
              </div>
            </div>
          )}
          {step === 1 && game === "rivals" && (
            <div className="space-y-6">
              <RivRankSection
                label="Target rank"
                rank={rTgtR}
                div={rTgtD}
                allowEternity={true}
                setRank={(r) => { setRTgtR(r); setRTgtD(r === "Eternity" ? null : 1); }}
                setDiv={setRTgtD}
              />
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Mode</h3>
                <div className="flex gap-2">
                  <ModePill active={rMode === "duo"} onClick={() => setRMode("duo")}>
                    Duo · full price
                  </ModePill>
                  <ModePill active={rMode === "solo"} onClick={() => setRMode("solo")}>
                    Solo · −15%
                  </ModePill>
                </div>
              </div>
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Add-ons</h3>
                <div className="grid sm:grid-cols-3 gap-2">
                  {RIV_ADDONS.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => setRAddons((prev) => {
                        const next = new Set(prev);
                        if (next.has(a.id)) next.delete(a.id);
                        else next.add(a.id);
                        return next;
                      })}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        rAddons.has(a.id)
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
              </div>
            </div>
          )}

          {/* STEP 2: Review & checkout */}
          {step === 2 && (
            <ReviewCheckout
              productId={productId}
              game={game}
              boost={boostPayload}
              total={total}
              invalid={invalid}
              qty={qty}
              setQty={setQty}
              lineTotal={lineTotal}
            />
          )}
        </div>

        {/* Sticky summary + nav */}
        <div className="border-t border-[var(--border)] px-6 py-4 flex items-center gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-3">
              <div className="text-[0.65rem] uppercase tracking-wider text-[var(--text-muted)]">
                Subtotal
              </div>
              <a
                href="https://deathbed.cc/terms-of-service"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#60a5fa", textDecoration: "underline" }}
                className="text-[0.65rem] font-semibold"
              >
                Terms of Service
              </a>
            </div>
            <div className="text-xl font-black brand-text">
              ${total.toFixed(2)}
            </div>
          </div>

          {/* Dots */}
          <div className="flex items-center gap-1.5">
            {Array.from({ length: numSteps }).map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                aria-label={`Go to step ${i + 1}`}
                className={`h-2 rounded-full transition-all ${
                  i === step
                    ? "w-6 bg-[var(--primary)]"
                    : "w-2 bg-[var(--border-2)] hover:bg-[var(--primary)]/50"
                }`}
              />
            ))}
          </div>

          {/* Nav buttons */}
          <div className="flex gap-2">
            {step > 0 && (
              <button
                onClick={goPrev}
                className="px-4 py-2 rounded-lg bg-white/[0.04] border border-[var(--border)] text-sm font-semibold hover:bg-white/[0.08]"
              >
                Back
              </button>
            )}
            {step < numSteps - 1 && (
              <button
                onClick={goNext}
                className="px-4 py-2 rounded-lg bg-gradient-to-br from-[var(--accent)] to-[var(--accent-dk)] text-white text-sm font-bold hover:opacity-95"
              >
                Next →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ── Sub-components ───────────────────────────────────────

function ValRankSection({
  label, rank, div, setRank, setDiv,
}: {
  label: string;
  rank: ValRank;
  div: number;
  setRank: (r: ValRank) => void;
  setDiv: (d: number) => void;
}) {
  return (
    <div>
      <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">{label}</h3>
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 mb-3">
        {VAL_RANKS.map((r) => (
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
            <img src={VAL_RANK_ICONS[r]} alt={r} className="w-10 h-10 object-contain"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
            <span className="text-[0.65rem] font-semibold uppercase tracking-wider">{r}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        {[1, 2, 3].map((d) => (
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

function RivRankSection({
  label, rank, div, allowEternity, setRank, setDiv,
}: {
  label: string;
  rank: RivRank | "Eternity";
  div: number | null;
  allowEternity: boolean;
  setRank: (r: RivRank | "Eternity") => void;
  setDiv: (d: number) => void;
}) {
  const opts: (RivRank | "Eternity")[] = allowEternity ? [...RIV_RANKS, "Eternity"] : [...RIV_RANKS];
  return (
    <div>
      <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">{label}</h3>
      <div className={`grid gap-1.5 grid-cols-4 ${allowEternity ? "sm:grid-cols-8" : "sm:grid-cols-7"} mb-3`}>
        {opts.map((r) => (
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
            <img src={RIV_RANK_ICONS[r]} alt={r} className="w-10 h-10 object-contain"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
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

function ModePill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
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

function ReviewCheckout({
  productId, game, boost, total, invalid, qty, setQty, lineTotal,
}: {
  productId: string;
  game: "valorant" | "rivals";
  boost: { game: "valorant" | "rivals"; from: string; to: string; mode?: string; addons?: string[] };
  total: number;
  invalid: boolean;
  qty: number;
  setQty: (n: number) => void;
  lineTotal: number;
}) {
  const meta = BOOST_DESCRIPTIONS[game];
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  useEffect(() => { setCoupon(null); }, [lineTotal]);
  return (
    <div className="flex flex-col gap-4">
      <ProductInfoTabs productName={meta.name} description={meta.description} />

      <div className="bg-[var(--bg-3)] border border-[var(--border)] rounded-xl p-4 flex flex-col gap-2">
        <div className="flex justify-between text-sm">
          <span className="text-[var(--text-muted)]">From</span>
          <span className="font-bold">{boost.from}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-[var(--text-muted)]">To</span>
          <span className="font-bold">{boost.to}</span>
        </div>
        {boost.mode && (
          <div className="flex justify-between text-sm">
            <span className="text-[var(--text-muted)]">Mode</span>
            <span className="font-bold">{boost.mode}</span>
          </div>
        )}
        {boost.addons && boost.addons.length > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-[var(--text-muted)]">Add-ons</span>
            <span className="font-bold">{boost.addons.join(", ")}</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Quantity</span>
        <div className="inline-flex items-center rounded-lg border border-[var(--border-2)] bg-[var(--bg-3)] overflow-hidden ml-auto">
          <button
            type="button"
            onClick={() => setQty(Math.max(1, qty - 1))}
            disabled={qty <= 1}
            className="px-3 py-1.5 text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-40"
          >−</button>
          <input
            type="number"
            min={1}
            max={99}
            value={qty}
            onChange={(e) => {
              const n = parseInt(e.target.value, 10);
              setQty(Number.isFinite(n) ? Math.min(99, Math.max(1, n)) : 1);
            }}
            className="w-10 text-center bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="button"
            onClick={() => setQty(Math.min(99, qty + 1))}
            disabled={qty >= 99}
            className="px-3 py-1.5 text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-40"
          >+</button>
        </div>
      </div>

      <div className="flex items-baseline border-t border-[var(--border)] pt-3">
        <span className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Total</span>
        <a
          href="https://deathbed.cc/terms-of-service"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "#60a5fa", textDecoration: "underline" }}
          className="ml-3 text-xs font-semibold"
        >
          Terms of Service
        </a>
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

      {invalid ? (
        <p className="text-sm text-[#f87171]">Target rank must be above current rank.</p>
      ) : (
        <>
          <CouponInput
            subtotal={Math.round(lineTotal * 100) / 100}
            applied={coupon}
            onChange={setCoupon}
          />
          <BuyButton productId={productId} boost={boost} quantity={qty} couponCode={coupon?.code ?? null} />
        </>
      )}
    </div>
  );
}
