"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

type OrderRow = {
  id: string;
  amount: string;
  status: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  payCurrency: string | null;
  productId: string;
  createdAt: Date | string;
  paidAt: Date | string | null;
};
type LineRow = {
  orderId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: string;
};
type Prod = {
  id: string;
  name: string;
  categoryId: string | null;
  price?: string;
  originalPrice?: string | null;
};
type Cat = { id: string; name: string };

type BookProps = {
  orders: OrderRow[];
  lines: LineRow[];
  products: Prod[];
  categories: Cat[];
};

const RANGES = [
  { key: "7",  label: "7d"  },
  { key: "14", label: "14d" },
  { key: "30", label: "30d" },
  { key: "90", label: "90d" },
] as const;

const STATUS_COLOR: Record<string, string> = {
  pending:   "#fbbf24",
  paid:      "#60a5fa",
  delivered: "#4ade80",
  refunded:  "#c084fc",
  failed:    "#f87171",
};

export function OverviewBook({
  orders,
  lines,
  products,
  categories,
}: BookProps) {
  const [rangeKey, setRangeKey] = useState<(typeof RANGES)[number]["key"]>("30");
  const rangeDays = parseInt(rangeKey, 10);

  // Window orders to selected range.
  const cutoff = useMemo(() => Date.now() - rangeDays * 24 * 60 * 60 * 1000, [rangeDays]);
  const inRange = useMemo(
    () => orders.filter((o) => new Date(o.createdAt).getTime() >= cutoff),
    [orders, cutoff],
  );
  const linesInRange = useMemo(() => {
    const ids = new Set(inRange.map((o) => o.id));
    return lines.filter((l) => ids.has(l.orderId));
  }, [lines, inRange]);

  // ── Daily revenue (paid + delivered orders, by paidAt fallback createdAt)
  const daily = useMemo(() => {
    const buckets: Record<string, number> = {};
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const k = d.toISOString().slice(0, 10);
      buckets[k] = 0;
    }
    for (const o of inRange) {
      if (o.status !== "paid" && o.status !== "delivered") continue;
      const when = o.paidAt ?? o.createdAt;
      const k = new Date(when).toISOString().slice(0, 10);
      if (buckets[k] !== undefined) buckets[k] += Number(o.amount);
    }
    return Object.entries(buckets).map(([date, value]) => ({ date, value }));
  }, [inRange, rangeDays]);
  const totalRevenue = daily.reduce((s, d) => s + d.value, 0);

  // ── Order status breakdown
  const byStatus = useMemo(() => {
    const m: Record<string, number> = {};
    for (const o of inRange) m[o.status] = (m[o.status] ?? 0) + 1;
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [inRange]);

  // ── Top products by quantity sold
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const topProducts = useMemo(() => {
    const m = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const l of linesInRange) {
      const cur = m.get(l.productId) ?? { name: l.productName, qty: 0, revenue: 0 };
      cur.qty += l.quantity;
      cur.revenue += Number(l.unitPrice) * l.quantity;
      m.set(l.productId, cur);
    }
    return Array.from(m.entries())
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8);
  }, [linesInRange]);

  // ── Revenue by category
  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of linesInRange) {
      const p = productById.get(l.productId);
      const cat = p?.categoryId ?? "—";
      m.set(cat, (m.get(cat) ?? 0) + Number(l.unitPrice) * l.quantity);
    }
    return Array.from(m.entries())
      .map(([catId, v]) => ({ catId, name: catById.get(catId)?.name ?? catId, revenue: v }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [linesInRange, productById, catById]);

  // ── Top-level KPIs
  const paidCount = inRange.filter((o) => o.status === "paid" || o.status === "delivered").length;
  const avgOrder = paidCount > 0 ? totalRevenue / paidCount : 0;
  const deliveredCount = inRange.filter((o) => o.fulfillmentStatus === "fulfilled").length;
  const conversionRate = inRange.length > 0 ? paidCount / inRange.length : 0;

  return (
    <div style={{ zoom: 0.95 }}>
      {/* Range pills */}
      <div className="flex flex-wrap gap-1.5 mb-5">
        {RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setRangeKey(r.key)}
            data-active={rangeKey === r.key}
            className="tab-pill"
          >
            Last {r.label}
          </button>
        ))}
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Kpi label="Revenue"        value={`$${totalRevenue.toFixed(2)}`} />
        <Kpi label="Paid orders"    value={paidCount} accent="blue" />
        <Kpi label="Avg order"      value={`$${avgOrder.toFixed(2)}`} />
        <Kpi label="Delivered"      value={deliveredCount} accent="green" hint={`${Math.round(conversionRate * 100)}% conversion`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Daily revenue bar chart */}
        <div className="panel p-5">
          <header className="flex items-baseline justify-between mb-4">
            <h2 className="text-sm font-bold text-[var(--text)]">Daily revenue</h2>
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">last {rangeDays}d</span>
          </header>
          <BarChart data={daily.map((d) => ({ label: d.date.slice(5), value: d.value }))} format={(v) => `$${v.toFixed(0)}`} />
        </div>

        {/* Orders by status */}
        <div className="panel p-5">
          <header className="flex items-baseline justify-between mb-4">
            <h2 className="text-sm font-bold text-[var(--text)]">Orders by status</h2>
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{inRange.length} total</span>
          </header>
          <HBarChart
            data={byStatus.map(([k, v]) => ({ label: k, value: v, color: STATUS_COLOR[k] ?? "#7a8799" }))}
            format={(v) => String(v)}
          />
        </div>

        {/* Top products by qty */}
        <div className="panel p-5">
          <header className="flex items-baseline justify-between mb-4">
            <h2 className="text-sm font-bold text-[var(--text)]">Top products</h2>
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">by units sold</span>
          </header>
          {topProducts.length === 0 ? (
            <p className="text-xs text-[var(--text-dim)] py-6 text-center">No paid orders in this window.</p>
          ) : (
            <HBarChart
              data={topProducts.map((p) => ({ label: p.name, value: p.qty, sub: `$${p.revenue.toFixed(2)}` }))}
              format={(v) => `${v} unit${v === 1 ? "" : "s"}`}
            />
          )}
        </div>

        {/* Revenue by category */}
        <div className="panel p-5">
          <header className="flex items-baseline justify-between mb-4">
            <h2 className="text-sm font-bold text-[var(--text)]">Revenue by category</h2>
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">USD</span>
          </header>
          {byCategory.length === 0 ? (
            <p className="text-xs text-[var(--text-dim)] py-6 text-center">No data.</p>
          ) : (
            <HBarChart
              data={byCategory.map((c) => ({ label: c.name, value: c.revenue }))}
              format={(v) => `$${v.toFixed(2)}`}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, accent, hint }: { label: string; value: string | number; accent?: "blue" | "green"; hint?: string }) {
  const color =
    accent === "blue"  ? "text-[#60a5fa]" :
    accent === "green" ? "text-[#4ade80]" :
                          "brand-text";
  return (
    <div className="stat-card">
      <p className="stat-label">{label}</p>
      <p className={`stat-value ${color}`}>{value}</p>
      {hint && <p className="text-[10px] text-[var(--text-dim)] mt-0.5">{hint}</p>}
    </div>
  );
}

function BarChart({ data, format }: { data: { label: string; value: number }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-end gap-[2px] h-32">
        {data.map((d, i) => (
          <div
            key={i}
            title={`${d.label}: ${format(d.value)}`}
            className="flex-1 rounded-t bg-gradient-to-t from-[var(--accent)] to-[var(--primary)] opacity-90 hover:opacity-100 transition-opacity min-h-[2px]"
            style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[10px] text-[var(--text-dim)] mt-1">
        <span>{data[0]?.label}</span>
        <span className="font-mono">peak {format(max)}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  );
}

function HBarChart({
  data,
  format,
}: {
  data: { label: string; value: number; color?: string; sub?: string }[];
  format: (v: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex flex-col gap-2">
      {data.map((d, i) => (
        <div key={i} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-[var(--text)] truncate">{d.label}</span>
            <span className="font-mono tabular-nums text-[var(--text-muted)] shrink-0">
              {format(d.value)}
              {d.sub && <span className="text-[var(--text-dim)] ml-1.5">{d.sub}</span>}
            </span>
          </div>
          <div className="h-2 rounded bg-[var(--bg)] overflow-hidden">
            <div
              className="h-full rounded transition-all"
              style={{
                width: `${(d.value / max) * 100}%`,
                background: d.color ?? "linear-gradient(90deg, var(--accent), var(--primary))",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Revenue book ─────────────────────────────────────────────────────────
// Spreadsheet-style P&L calculator. For each product the user enters a
// per-unit cost (what we pay to acquire it). The page computes margin,
// markup, takehome, and an affiliate payout column using a global
// commission percentage. Costs and commission rate persist in
// localStorage so values stick across refreshes — no DB write yet.
// New RevenueBook — what-if calculator. Profiles + bidirectional market/markup.
const REVENUE_LS_PROFILES_BASE = "deathbed.sheet.revenue.profiles.v2";

type BoostState = {
  game: "valorant" | "rivals";
  fromR: string;
  fromD: number;
  toR: string;
  toD: number;
  mode: "solo" | "duo";
  addons: string[];
};
type RevenueProfile = {
  name: string;
  markets: Record<string, string>;
  affiliates?: Record<string, string>;
  boosts?: Record<string, BoostState>;
};

// Boost calculator tables — mirror src/app/shop/BoostModal.tsx in the shop
// repo. The "our price" for a boost product is computed from these
// multipliers, not the static products.price column.
const BOOST_PRODUCT_IDS: Record<string, "valorant" | "rivals"> = {
  "valorant-rank-boost": "valorant",
  "marvel-rivals-rank-boost": "rivals",
};
const VAL_RANKS = ["Iron","Bronze","Silver","Gold","Platinum","Diamond","Ascendant","Immortal"] as const;
const VAL_PRICES: Record<string, [number, number, number]> = {
  Iron: [6,6,6], Bronze: [6,6,6], Silver: [6,6,6], Gold: [6,6,6],
  Platinum: [6.25, 7.5, 9], Diamond: [11, 13.5, 16.5],
  Ascendant: [20, 24.5, 29.5], Immortal: [35.5, 42.5, 50],
};
const RIV_RANKS = ["Bronze","Silver","Gold","Platinum","Diamond","Grandmaster","Celestial"] as const;
// Eternity is the cap rank for Rivals — no divisions, sits one index past
// the final Celestial tier (mirrors BoostModal's RIV_ETERNITY_IDX).
const RIV_RANKS_WITH_ETERNITY = [...RIV_RANKS, "Eternity"] as const;
const RIV_ETERNITY_IDX = RIV_RANKS.length * 3;
const RIV_PRICES: Record<string, [number, number, number]> = {
  Bronze: [1.51, 1.66, 1.86], Silver: [1.86, 2.05, 2.29], Gold: [2.39, 2.62, 2.94],
  Platinum: [4.02, 4.42, 4.95], Diamond: [9.52, 10.47, 11.74],
  Grandmaster: [14.88, 16.37, 18.36], Celestial: [36.16, 39.78, 44.60],
};
const BOOST_ADDONS = [
  { id: "live",     label: "Live",     pct: 0.15 },
  { id: "balanced", label: "Balanced", pct: 0.10 },
  { id: "express",  label: "Express",  pct: 0.25 },
] as const;
function valIdx(r: string, d: number) { return VAL_RANKS.indexOf(r as typeof VAL_RANKS[number]) * 3 + (d - 1); }
function rivIdx(r: string, d: number) {
  if (r === "Eternity") return RIV_ETERNITY_IDX;
  return RIV_RANKS.indexOf(r as typeof RIV_RANKS[number]) * 3 + (3 - d);
}
function computeBoostPrice(s: BoostState): number {
  const ranks = s.game === "valorant" ? VAL_RANKS : RIV_RANKS;
  const prices = s.game === "valorant" ? VAL_PRICES : RIV_PRICES;
  const fi = s.game === "valorant" ? valIdx(s.fromR, s.fromD) : rivIdx(s.fromR, s.fromD);
  const ti = s.game === "valorant" ? valIdx(s.toR, s.toD) : rivIdx(s.toR, s.toD);
  if (ti <= fi) return 0;
  let base = 0;
  for (let i = fi; i < ti; i++) base += prices[ranks[Math.floor(i / 3)]][i % 3];
  const modeMult = s.mode === "solo" ? 0.85 : 1;
  const addonMult = 1 + BOOST_ADDONS.filter((a) => s.addons.includes(a.id)).reduce((sum, a) => sum + a.pct, 0);
  return base * modeMult * addonMult;
}
function defaultBoost(game: "valorant" | "rivals"): BoostState {
  return game === "valorant"
    ? { game, fromR: "Iron", fromD: 1, toR: "Gold", toD: 1, mode: "duo", addons: [] }
    : { game, fromR: "Bronze", fromD: 3, toR: "Diamond", toD: 3, mode: "duo", addons: [] };
}

// Stable per-product default discount in the 25-50% range. Hash the
// product id so each product gets a consistent baseline that doesn't
// jump around between renders.
function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function defaultMarketFor(ourPrice: number, productId: string): number {
  const frac = 0.25 + (hashCode(productId) % 26) / 100; // 0.25..0.50
  return Math.round(ourPrice * (1 - frac) * 100) / 100;
}

export function RevenueBook({ products, categories }: BookProps) {
  // Each Sheet workspace (the extra sidebar entries created via the +)
  // scopes its profiles by the `ws` query param so swapping workspaces
  // swaps the dataset entirely.
  const params = useSearchParams();
  const ws = params?.get("ws") ?? "";
  const lsKey = ws ? `${REVENUE_LS_PROFILES_BASE}.${ws}` : REVENUE_LS_PROFILES_BASE;

  const [profiles, setProfiles] = useState<RevenueProfile[]>([{ name: "Default", markets: {} }]);
  const [activeName, setActiveName] = useState<string>("Default");

  // Re-hydrate whenever the workspace changes.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(lsKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
          setProfiles(parsed.profiles);
          setActiveName(typeof parsed.active === "string" ? parsed.active : parsed.profiles[0].name);
        } else {
          setProfiles([{ name: "Default", markets: {} }]);
          setActiveName("Default");
        }
      } else {
        setProfiles([{ name: "Default", markets: {} }]);
        setActiveName("Default");
      }
    } catch {}
  }, [lsKey]);
  useEffect(() => {
    try {
      localStorage.setItem(lsKey, JSON.stringify({ profiles, active: activeName }));
    } catch {}
  }, [profiles, activeName, lsKey]);

  const active = profiles.find((p) => p.name === activeName) ?? profiles[0];
  const markets = active.markets;
  const affiliates = active.affiliates ?? {};
  const boosts = active.boosts ?? {};

  function setBoost(productId: string, patch: Partial<BoostState>) {
    const game = BOOST_PRODUCT_IDS[productId];
    if (!game) return;
    setProfiles((prev) =>
      prev.map((p) =>
        p.name === activeName
          ? {
              ...p,
              boosts: {
                ...(p.boosts ?? {}),
                [productId]: { ...defaultBoost(game), ...(p.boosts?.[productId] ?? {}), ...patch },
              },
            }
          : p,
      ),
    );
  }

  // Category filter — single value applied across profile switches. "all"
  // shows every product; a categoryId narrows to that bucket. Auto-resets
  // to "all" if the selected category disappears (e.g. category deleted
  // elsewhere in the admin) so the table is never silently empty.
  const [activeCat, setActiveCat] = useState<string>("all");
  useEffect(() => {
    if (activeCat === "__custom") return;
    if (activeCat !== "all" && !categories.some((c) => c.id === activeCat)) {
      setActiveCat("all");
    }
  }, [categories, activeCat]);

  // Projection panel — opens below the table. User picks a horizon (day,
  // week, month, year) and a default sales/day rate that bulk-fills every
  // row; each row can be overridden. We multiply projected sales × net per
  // unit (after market price + affiliate commission) for the per-row and
  // grand totals so it reflects everything visible in the current table.
  // Min/Max panel — given a net goal, show the fewest units (sell only the
  // highest-net product in each category) and the most units (sell only the
  // lowest-net product). Mixing other products always lands between the two,
  // so these are the tight bounds.
  const [showMinMax, setShowMinMax] = useState(false);
  // If the Custom pill is the active filter and Min/Max gets hidden, fall
  // back to "all" so the user doesn't end up with a category they can no
  // longer see in the subheader.
  useEffect(() => {
    if (!showMinMax && activeCat === "__custom") setActiveCat("all");
  }, [showMinMax, activeCat]);
  // Goal is stored as net-per-day so switching the Min/Max horizon scales the
  // displayed goal the same way Projection scales its numbers.
  const [minMaxGoal, setMinMaxGoal] = useState<string>("33.33");
  const [minMaxHorizon, setMinMaxHorizon] = useState<"day" | "week" | "month" | "year">("month");
  const minMaxHorizonDays = minMaxHorizon === "day" ? 1 : minMaxHorizon === "week" ? 7 : minMaxHorizon === "month" ? 30 : 365;

  // Custom min/max "mixes" — user-built bundles of arbitrary products,
  // independent of the category groupings. Persisted in localStorage scoped
  // by workspace (same `ws` query param as the revenue profiles) so each
  // workspace carries its own set of mixes.
  type CustomMix = { name: string; productIds: string[] };
  const mixesLsKey = ws
    ? `deathbed.sheet.revenue.mixes.v1.${ws}`
    : "deathbed.sheet.revenue.mixes.v1";
  const [customMixes, setCustomMixes] = useState<CustomMix[]>([{ name: "Mix 1", productIds: [] }]);
  const [activeMixName, setActiveMixName] = useState<string>("Mix 1");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(mixesLsKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.mixes) && parsed.mixes.length > 0) {
          setCustomMixes(parsed.mixes);
          setActiveMixName(typeof parsed.active === "string" ? parsed.active : parsed.mixes[0].name);
          return;
        }
      }
    } catch {}
    setCustomMixes([{ name: "Mix 1", productIds: [] }]);
    setActiveMixName("Mix 1");
  }, [mixesLsKey]);
  useEffect(() => {
    try {
      localStorage.setItem(mixesLsKey, JSON.stringify({ mixes: customMixes, active: activeMixName }));
    } catch {}
  }, [customMixes, activeMixName, mixesLsKey]);
  const activeMix = customMixes.find((m) => m.name === activeMixName) ?? customMixes[0];
  const [creatingMix, setCreatingMix] = useState(false);
  const [draftMixName, setDraftMixName] = useState("");
  function commitNewMix() {
    const trimmed = draftMixName.trim() || `Mix ${customMixes.length + 1}`;
    if (customMixes.some((m) => m.name === trimmed)) {
      setCreatingMix(false);
      setDraftMixName("");
      setActiveMixName(trimmed);
      return;
    }
    setCustomMixes((prev) => [...prev, { name: trimmed, productIds: [] }]);
    setActiveMixName(trimmed);
    setCreatingMix(false);
    setDraftMixName("");
  }
  function removeMix(name: string) {
    setCustomMixes((prev) => {
      const next = prev.filter((m) => m.name !== name);
      if (next.length === 0) return [{ name: "Mix 1", productIds: [] }];
      return next;
    });
    setActiveMixName((prev) => (prev === name ? (customMixes.find((m) => m.name !== name)?.name ?? "Mix 1") : prev));
  }
  function addProductToMix(productId: string) {
    if (!productId) return;
    setCustomMixes((prev) =>
      prev.map((m) =>
        m.name === activeMixName && !m.productIds.includes(productId)
          ? { ...m, productIds: [...m.productIds, productId] }
          : m,
      ),
    );
  }
  function importCategoryIntoMix(catId: string) {
    if (!catId) return;
    const ids = products
      .filter((p) => (p.categoryId ?? "__uncat") === catId)
      .map((p) => p.id);
    setCustomMixes((prev) =>
      prev.map((m) =>
        m.name === activeMixName
          ? { ...m, productIds: Array.from(new Set([...m.productIds, ...ids])) }
          : m,
      ),
    );
  }
  function removeProductFromMix(productId: string) {
    setCustomMixes((prev) =>
      prev.map((m) =>
        m.name === activeMixName ? { ...m, productIds: m.productIds.filter((id) => id !== productId) } : m,
      ),
    );
  }

  const [showProjection, setShowProjection] = useState(false);
  const [projHorizon, setProjHorizon] = useState<"day" | "week" | "month" | "year">("month");
  // "per-item" lets every row carry its own sales/day (with a global
  // default). "total" splits a single sales/day number evenly across the
  // visible rows so you can ask "if I move N sales/day overall, what do I
  // net?" without configuring each product.
  const [projMode, setProjMode] = useState<"per-item" | "total">("per-item");
  const [projGlobalRate, setProjGlobalRate] = useState<string>("1");
  const [projTotalRate, setProjTotalRate] = useState<string>("10");
  const [projPerItem, setProjPerItem] = useState<Record<string, string>>({});
  const horizonDays = projHorizon === "day" ? 1 : projHorizon === "week" ? 7 : projHorizon === "month" ? 30 : 365;

  function setAffiliateRaw(productId: string, raw: string) {
    setProfiles((prev) =>
      prev.map((p) =>
        p.name === activeName
          ? { ...p, affiliates: { ...(p.affiliates ?? {}), [productId]: raw } }
          : p,
      ),
    );
  }

  function updateActive(producer: (m: Record<string, string>) => Record<string, string>) {
    setProfiles((prev) => prev.map((p) => (p.name === activeName ? { ...p, markets: producer(p.markets) } : p)));
  }

  function setMarketRaw(productId: string, raw: string) {
    updateActive((m) => ({ ...m, [productId]: raw }));
  }
  function setMarkupRaw(productId: string, raw: string) {
    const prod = products.find((x) => x.id === productId);
    if (!prod) return;
    const our = Number(prod.price ?? 0);
    const markup = Number(raw);
    if (!Number.isFinite(markup) || markup <= -100) {
      updateActive((m) => ({ ...m, [productId]: "" }));
      return;
    }
    const market = our / (1 + markup / 100);
    updateActive((m) => ({ ...m, [productId]: (Math.round(market * 100) / 100).toFixed(2) }));
  }

  // Inline confirm/create state replaces the jarring native prompt/confirm/
  // alert dialogs ("deathbed.vercel.app says…"). Each two-click action auto
  // disarms after 3s; the inline name input commits on Enter / blur.
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [pendingReset, setPendingReset] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  useEffect(() => {
    if (!pendingReset) return;
    const t = setTimeout(() => setPendingReset(false), 3000);
    return () => clearTimeout(t);
  }, [pendingReset]);
  useEffect(() => {
    if (!pendingDelete) return;
    const t = setTimeout(() => setPendingDelete(false), 3000);
    return () => clearTimeout(t);
  }, [pendingDelete]);

  function resetActive() {
    if (!pendingReset) { setPendingReset(true); return; }
    setPendingReset(false);
    updateActive(() => ({}));
  }
  function commitNewProfile() {
    const name = draftName.trim();
    if (!name) { setCreating(false); setDraftName(""); setNameError(null); return; }
    if (profiles.some((p) => p.name === name)) {
      setNameError("Name already in use");
      return;
    }
    setProfiles((prev) => [...prev, { name, markets: {} }]);
    setActiveName(name);
    setCreating(false);
    setDraftName("");
    setNameError(null);
  }
  function deleteProfile() {
    if (profiles.length <= 1) {
      setNameError("Can't delete the last profile");
      return;
    }
    if (!pendingDelete) { setPendingDelete(true); return; }
    setPendingDelete(false);
    setProfiles((prev) => prev.filter((p) => p.name !== activeName));
    setActiveName((prev) => profiles.filter((p) => p.name !== prev)[0]?.name ?? "Default");
  }

  const onEnterCommit = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      (e.target as HTMLInputElement).blur();
    }
  };

  const filteredProducts =
    activeCat === "all"
      ? products
      : activeCat === "__custom"
        ? products.filter((p) => activeMix.productIds.includes(p.id))
        : products.filter((p) => p.categoryId === activeCat);
  // Build a row for every product (ignoring the active category filter) so
  // dropdowns like the "+ Add product" picker can always offer the full
  // catalog, even when the current filter (e.g. __custom) hides everything.
  const buildRow = (p: Prod) => {
      const boostGame = BOOST_PRODUCT_IDS[p.id];
      const boostState = boostGame ? (boosts[p.id] ?? defaultBoost(boostGame)) : null;
      const ourPrice = boostState
        ? Math.round(computeBoostPrice(boostState) * 100) / 100
        : Number(p.price ?? 0);
      const override = markets[p.id];
      const marketPrice = override !== undefined && override !== ""
        ? Number(override)
        : defaultMarketFor(ourPrice, p.id);
      const markupPct = marketPrice > 0 ? ((ourPrice - marketPrice) / marketPrice) * 100 : 0;
      const revenue = ourPrice - marketPrice;
      const affRaw = affiliates[p.id];
      const affPct = affRaw !== undefined && affRaw !== "" ? Number(affRaw) : 0;
      const commissionDue = revenue * (affPct / 100);
      const net = revenue - commissionDue;
      return { p, ourPrice, marketPrice, markupPct, revenue, commissionDue, net, boost: boostState };
    };
  const allRows = products.map(buildRow).sort((a, b) => a.p.name.localeCompare(b.p.name));
  const rows = filteredProducts.map(buildRow).sort((a, b) => a.p.name.localeCompare(b.p.name));

  return (
    <div style={{ zoom: 0.95 }}>
      {/* Profile selector */}
      <div className="flex flex-wrap gap-1.5 mb-4 items-center">
        {profiles.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => setActiveName(p.name)}
            data-active={p.name === activeName}
            className="tab-pill"
          >
            {p.name}
          </button>
        ))}
        {creating ? (
          <input
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            name="new-profile-name"
            value={draftName}
            onChange={(e) => { setDraftName(e.target.value); if (nameError) setNameError(null); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); commitNewProfile(); }
              else if (e.key === "Escape") { setCreating(false); setDraftName(""); setNameError(null); }
            }}
            onBlur={() => { if (!draftName.trim()) { setCreating(false); setNameError(null); } else commitNewProfile(); }}
            placeholder="profile name…"
            className="tab-pill"
            style={{ minWidth: 140, padding: "8px 12px", background: "var(--bg)" }}
          />
        ) : (
          <button
            type="button"
            onClick={() => { setCreating(true); setNameError(null); }}
            title="New profile"
            className="tab-pill"
            style={{ minWidth: 36, padding: "8px 12px" }}
          >
            +
          </button>
        )}
        {nameError && (
          <span className="text-[11px] text-[#f87171]">{nameError}</span>
        )}
        <span className="ml-auto inline-flex gap-2">
          <button
            type="button"
            onClick={() => setShowProjection((v) => !v)}
            title="Project revenue for the current table"
            className={`text-xs font-semibold px-3 py-1.5 rounded-md ${
              showProjection
                ? "border border-[var(--primary)] text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {showProjection ? "Hide projection" : "Projection"}
          </button>
          <button
            type="button"
            onClick={() => setShowMinMax((v) => !v)}
            title="Min / max units per category to hit a net goal"
            className={`text-xs font-semibold px-3 py-1.5 rounded-md ${
              showMinMax
                ? "border border-[var(--primary)] text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {showMinMax ? "Hide min/max" : "Min/Max"}
          </button>
          <button
            type="button"
            onClick={resetActive}
            title={pendingReset ? "Click again to confirm" : `Reset "${activeName}" to baseline`}
            className={`text-xs font-semibold px-3 py-1.5 rounded-md ${
              pendingReset
                ? "border border-[var(--primary)] text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {pendingReset ? "confirm reset?" : "Reset to default"}
          </button>
          <button
            type="button"
            onClick={deleteProfile}
            title={pendingDelete ? "Click again to confirm" : `Delete "${activeName}"`}
            className={`text-xs font-semibold px-3 py-1.5 rounded-md text-[#f87171] ${
              pendingDelete ? "border border-[#f87171] bg-[#f87171]/10" : "hover:bg-[#f87171]/10"
            }`}
          >
            {pendingDelete ? "confirm delete?" : "Delete profile"}
          </button>
        </span>
      </div>

      {/* Category filter — subheader under the active profile. Stays synced
          with the categories prop so adding/renaming/removing a category in
          the inventory admin shows up here on next render. */}
      <div className="flex flex-wrap gap-1 mb-3 pl-1 text-[11px]">
        <button
          type="button"
          onClick={() => setActiveCat("all")}
          data-active={activeCat === "all"}
          className="tab-pill"
          style={{ padding: "4px 10px", fontSize: "11px" }}
        >
          All
          <span className="ml-1 text-[var(--text-dim)]">{products.length}</span>
        </button>
        {categories.map((c) => {
          const count = products.filter((p) => p.categoryId === c.id).length;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCat(c.id)}
              data-active={activeCat === c.id}
              className="tab-pill"
              style={{ padding: "4px 10px", fontSize: "11px" }}
            >
              {c.name}
              <span className="ml-1 text-[var(--text-dim)]">{count}</span>
            </button>
          );
        })}
        {/* Custom-mix pill — only surfaces when Min/Max is open. Selecting it
            filters the Revenue table to the active mix's products. */}
        {showMinMax && (
          <button
            type="button"
            onClick={() => setActiveCat("__custom")}
            data-active={activeCat === "__custom"}
            className="tab-pill"
            style={{ padding: "4px 10px", fontSize: "11px" }}
            title={`Custom mix: ${activeMix.name}`}
          >
            Custom: {activeMix.name}
            <span className="ml-1 text-[var(--text-dim)]">{activeMix.productIds.length}</span>
          </button>
        )}
      </div>

      <p className="text-[10px] text-[var(--text-dim)] italic mb-3">
        Profile values are stored on this device. Default market = 25-50% less than our price.
      </p>

      {showMinMax && (() => {
        const goalPerDay = Number(minMaxGoal);
        const validGoal = Number.isFinite(goalPerDay) && goalPerDay > 0 ? goalPerDay * minMaxHorizonDays : 0;
        const displayGoal = Number.isFinite(goalPerDay) && goalPerDay >= 0 ? goalPerDay * minMaxHorizonDays : 0;
        const numStr = (n: number) => Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "";
        // Group rows by category — only categories with at least one
        // positive-net row produce useful bounds. Rows with net ≤ 0 are
        // skipped (you can't reach a positive goal via a loss-making item).
        const byCat = new Map<string, typeof rows>();
        for (const r of rows) {
          if (r.net <= 0) continue;
          const key = r.p.categoryId ?? "__uncat";
          const list = byCat.get(key) ?? [];
          list.push(r);
          byCat.set(key, list);
        }
        const catName = (id: string) => {
          if (id === "__uncat") return "Uncategorized";
          return categories.find((c) => c.id === id)?.name ?? id;
        };
        const fmtUnits = (n: number) => n.toLocaleString();
        return (
          <div className="panel mb-4 p-4">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <h3 className="text-sm font-bold">Min / Max units to hit profit goal</h3>
              <div className="inline-flex gap-1">
                {(["day", "week", "month", "year"] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setMinMaxHorizon(h)}
                    data-active={minMaxHorizon === h}
                    className="tab-pill"
                    style={{ padding: "4px 10px", fontSize: "11px" }}
                  >
                    per {h}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
                Profit goal
                <span className="text-[var(--text-dim)]">$</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={numStr(displayGoal)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setMinMaxGoal(Number.isFinite(v) && v >= 0 ? String(v / minMaxHorizonDays) : "");
                  }}
                  className="w-28 px-2 py-1 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs text-right"
                />
              </label>
              <span className="ml-auto text-[11px] text-[var(--text-dim)]">
                Units shown are the total for the selected period. Min = highest-net product; Max = lowest-positive-net.
              </span>
            </div>
            {/* Custom-mix controls: profile pills + product picker + import
                whole category. Only render when the Custom subheader pill is
                the active filter — keeps non-custom views clean. */}
            {activeCat === "__custom" && (<>
            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] mr-1">
                Custom mix
              </span>
              {customMixes.map((m) => (
                <span key={m.name} className="inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveMixName(m.name)}
                    data-active={m.name === activeMixName}
                    className="tab-pill"
                    style={{ padding: "4px 10px", fontSize: "11px" }}
                  >
                    {m.name}
                  </button>
                  {customMixes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeMix(m.name)}
                      title={`Remove ${m.name}`}
                      className="text-[var(--text-dim)] hover:text-[#f87171] text-xs px-1"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
              {creatingMix ? (
                <input
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  value={draftMixName}
                  onChange={(e) => setDraftMixName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") { e.preventDefault(); commitNewMix(); }
                    else if (e.key === "Escape") { setCreatingMix(false); setDraftMixName(""); }
                  }}
                  onBlur={commitNewMix}
                  placeholder={`Mix ${customMixes.length + 1}`}
                  className="tab-pill"
                  style={{ padding: "4px 10px", fontSize: "11px", minWidth: 100, background: "var(--bg)" }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setCreatingMix(true)}
                  title="New mix"
                  className="tab-pill"
                  style={{ padding: "4px 10px", fontSize: "11px" }}
                >
                  +
                </button>
              )}

              <select
                value=""
                onChange={(e) => { addProductToMix(e.target.value); e.currentTarget.value = ""; }}
                className="ml-2 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text-muted)]"
              >
                <option value="">+ Add product</option>
                {allRows
                  .filter((r) => r.net > 0 && !activeMix.productIds.includes(r.p.id))
                  .sort((a, b) => a.p.name.localeCompare(b.p.name))
                  .map((r) => (
                    <option key={r.p.id} value={r.p.id}>
                      {r.p.name} (${r.net.toFixed(2)} profit)
                    </option>
                  ))}
              </select>

              <select
                value=""
                onChange={(e) => { importCategoryIntoMix(e.target.value); e.currentTarget.value = ""; }}
                className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text-muted)]"
              >
                <option value="">⤵ Import category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            {activeMix.productIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mb-3">
                {activeMix.productIds.map((pid) => {
                  const r = rows.find((x) => x.p.id === pid);
                  return (
                    <span key={pid} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-[11px]">
                      <span>{r?.p.name ?? pid}</span>
                      <button
                        type="button"
                        onClick={() => removeProductFromMix(pid)}
                        className="text-[var(--text-dim)] hover:text-[#f87171]"
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
            </>)}

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Category / Path</th>
                    <th className="px-3 py-2 text-left">Product</th>
                    <th className="px-3 py-2 text-right">Per unit</th>
                    <th className="px-3 py-2 text-right">Aff %</th>
                    <th className="px-3 py-2 text-right">Units</th>
                    <th className="px-3 py-2 text-right">Total net</th>
                    <th className="px-3 py-2 text-right">Total aff cut</th>
                    <th className="px-3 py-2 text-right">Total profit</th>
                  </tr>
                </thead>
                <tbody>
                  {[...byCat.entries()]
                    .sort((a, b) => catName(a[0]).localeCompare(catName(b[0])))
                    .flatMap(([catId, list]) => {
                      const best = list.reduce((acc, r) => (r.net > acc.net ? r : acc), list[0]);
                      const worst = list.reduce((acc, r) => (r.net < acc.net ? r : acc), list[0]);
                      const renderRow = (
                        kind: "min" | "max",
                        r: typeof best,
                        units: number,
                      ) => {
                        const affPct = Number(affiliates[r.p.id] ?? 0) || 0;
                        const affPerUnit = r.revenue * (affPct / 100);
                        const totalRevenue = units * r.revenue;
                        const totalCut = units * affPerUnit;
                        const totalProfit = units * r.net;
                        return (
                          <tr key={`${catId}-${kind}`} className="border-t border-[var(--border)]">
                            <td className="px-3 py-2">
                              <div className="font-semibold">{catName(catId)}</div>
                              <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">
                                {kind === "min" ? "Min (fastest)" : "Max (slowest)"}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-[var(--text-muted)]">{r.p.name}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                              <span className="text-[var(--text)]">${r.revenue.toFixed(2)}</span>
                              <span className="text-[var(--text-dim)]"> net − </span>
                              <span className="text-[#f87171]">${affPerUnit.toFixed(2)}</span>
                              <span className="text-[var(--text-dim)]"> aff = </span>
                              <span className="text-[#4ade80]">${r.net.toFixed(2)}</span>
                              <span className="text-[var(--text-dim)]"> profit</span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                value={affiliates[r.p.id] ?? ""}
                                onChange={(e) => setAffiliateRaw(r.p.id, e.target.value.replace(/[^0-9.]/g, ""))}
                                placeholder="0"
                                className="w-14 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-right text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                              />
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {validGoal > 0 ? fmtUnits(units) : "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--text-muted)]">
                              {validGoal > 0 ? `$${totalRevenue.toFixed(2)}` : "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[#f87171]">
                              {validGoal > 0 ? `$${totalCut.toFixed(2)}` : "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#4ade80]">
                              {validGoal > 0 ? `$${totalProfit.toFixed(2)}` : "—"}
                            </td>
                          </tr>
                        );
                      };
                      const minUnits = validGoal > 0 ? Math.ceil(validGoal / best.net) : 0;
                      const maxUnits = validGoal > 0 ? Math.ceil(validGoal / worst.net) : 0;
                      return [renderRow("min", best, minUnits), renderRow("max", worst, maxUnits)];
                    })}
                  {/* Custom mix rows — only surface when the user has the
                      Custom subheader pill selected. In normal category views
                      we keep the table clean. */}
                  {activeCat === "__custom" && (() => {
                    const mixRows = rows.filter((r) => activeMix.productIds.includes(r.p.id) && r.net > 0);
                    if (mixRows.length === 0) {
                      return (
                        <tr className="border-t border-[var(--border)] bg-[var(--bg-2)]/30">
                          <td className="px-3 py-2 align-top">
                            <div className="font-semibold">{activeMix.name}</div>
                            <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Custom</div>
                          </td>
                          <td colSpan={7} className="px-3 py-2 text-[11px] text-[var(--text-dim)] italic">
                            Add products to this mix using the controls above the table.
                          </td>
                        </tr>
                      );
                    }
                    const best = mixRows.reduce((acc, r) => (r.net > acc.net ? r : acc), mixRows[0]);
                    const worst = mixRows.reduce((acc, r) => (r.net < acc.net ? r : acc), mixRows[0]);
                    const renderRow = (kind: "min" | "max", r: typeof best, units: number) => {
                      const affPct = Number(affiliates[r.p.id] ?? 0) || 0;
                      const affPerUnit = r.revenue * (affPct / 100);
                      const totalNet = units * r.revenue;
                      const totalCut = units * affPerUnit;
                      const totalProfit = units * r.net;
                      return (
                        <Fragment key={`mix-${kind}`}>
                        <tr className="border-t border-[var(--border)] bg-[var(--bg-2)]/30">
                          <td className="px-3 py-2 align-top">
                            <div className="font-semibold">{activeMix.name}</div>
                            <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">
                              Custom — {kind === "min" ? "Min (fastest)" : "Max (slowest)"}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-[var(--text-muted)]">{r.p.name}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                            <span className="text-[var(--text)]">${r.revenue.toFixed(2)}</span>
                            <span className="text-[var(--text-dim)]"> net − </span>
                            <span className="text-[#f87171]">${affPerUnit.toFixed(2)}</span>
                            <span className="text-[var(--text-dim)]"> aff = </span>
                            <span className="text-[#4ade80]">${r.net.toFixed(2)}</span>
                            <span className="text-[var(--text-dim)]"> profit</span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              value={affiliates[r.p.id] ?? ""}
                              onChange={(e) => setAffiliateRaw(r.p.id, e.target.value.replace(/[^0-9.]/g, ""))}
                              placeholder="0"
                              className="w-14 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-right text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {validGoal > 0 ? fmtUnits(units) : "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--text-muted)]">
                            {validGoal > 0 ? `$${totalNet.toFixed(2)}` : "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#f87171]">
                            {validGoal > 0 ? `$${totalCut.toFixed(2)}` : "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#4ade80]">
                            {validGoal > 0 ? `$${totalProfit.toFixed(2)}` : "—"}
                          </td>
                        </tr>
                        {r.boost && (
                          <tr className="bg-[var(--bg-2)]/30">
                            <td colSpan={8} className="px-3 py-2">
                              <BoostConfigRow
                                state={r.boost}
                                onChange={(patch) => setBoost(r.p.id, patch)}
                              />
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      );
                    };
                    const minUnits = validGoal > 0 ? Math.ceil(validGoal / best.net) : 0;
                    const maxUnits = validGoal > 0 ? Math.ceil(validGoal / worst.net) : 0;
                    return [renderRow("min", best, minUnits), renderRow("max", worst, maxUnits)];
                  })()}

                  {byCat.size === 0 && activeMix.productIds.length === 0 && (
                    <tr><td colSpan={8} className="px-3 py-6 text-center text-[var(--text-dim)]">No positive-net products to bound.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {showProjection && (() => {
        // Per-row projection rows derived from the same `rows` the table
        // below renders, so the projection always matches the visible
        // (profile + category-filtered) table.
        const rowCount = rows.length || 1;
        const totalRateNum = Number(projTotalRate);
        const totalRate = Number.isFinite(totalRateNum) && totalRateNum >= 0 ? totalRateNum : 0;
        const globalRateNum = Number(projGlobalRate);
        const globalRate = Number.isFinite(globalRateNum) && globalRateNum >= 0 ? globalRateNum : 0;
        const projRows = rows.map((r) => {
          let rate: number;
          if (projMode === "total") {
            rate = totalRate / rowCount;
          } else {
            const raw = projPerItem[r.p.id];
            const n = raw !== undefined && raw !== "" ? Number(raw) : globalRate;
            rate = Number.isFinite(n) && n >= 0 ? n : 0;
          }
          const projectedSales = rate * horizonDays;
          const projectedNet = projectedSales * r.net;
          const projectedRevenue = projectedSales * r.revenue;
          return { ...r, rate, projectedSales, projectedNet, projectedRevenue };
        });
        const totalSales = projRows.reduce((s, r) => s + r.projectedSales, 0);
        const totalRevenue = projRows.reduce((s, r) => s + r.projectedRevenue, 0);
        const totalNet = projRows.reduce((s, r) => s + r.projectedNet, 0);
        const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
        // Inputs need a comma-free numeric string — type="number" rejects
        // locale-formatted values like "2,800" and parsing breaks on edit.
        const num = (n: number) => Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "";
        return (
          <div className="panel mb-4 p-4">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <h3 className="text-sm font-bold">Projection</h3>
              <div className="inline-flex gap-1">
                {(["day", "week", "month", "year"] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setProjHorizon(h)}
                    data-active={projHorizon === h}
                    className="tab-pill"
                    style={{ padding: "4px 10px", fontSize: "11px" }}
                  >
                    per {h}
                  </button>
                ))}
              </div>
              <div className="inline-flex gap-1">
                <button
                  type="button"
                  onClick={() => setProjMode("per-item")}
                  data-active={projMode === "per-item"}
                  className="tab-pill"
                  style={{ padding: "4px 10px", fontSize: "11px" }}
                >
                  Per item
                </button>
                <button
                  type="button"
                  onClick={() => setProjMode("total")}
                  data-active={projMode === "total"}
                  className="tab-pill"
                  style={{ padding: "4px 10px", fontSize: "11px" }}
                >
                  Total
                </button>
              </div>
              {projMode === "per-item" ? (
                <>
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    Projected sales (default)
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={num(globalRate * horizonDays)}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setProjGlobalRate(Number.isFinite(v) && v >= 0 ? String(v / horizonDays) : "");
                      }}
                      className="w-24 px-2 py-1 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs text-right"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setProjPerItem({})}
                    className="text-xs text-[var(--text-dim)] hover:text-[var(--text)] underline"
                    title="Clear all per-item overrides"
                  >
                    clear overrides
                  </button>
                </>
              ) : (
                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  Total projected sales
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={num(totalRate * horizonDays)}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setProjTotalRate(Number.isFinite(v) && v >= 0 ? String(v / horizonDays) : "");
                    }}
                    className="w-28 px-2 py-1 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs text-right"
                  />
                  <span className="text-[10px] text-[var(--text-dim)]">split evenly across {rows.length} item{rows.length === 1 ? "" : "s"}</span>
                </label>
              )}
              <span className="ml-auto text-[11px] text-[var(--text-dim)]">
                Net uses market price minus affiliate commission for the active profile.
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Product</th>
                    <th className="px-3 py-2 text-right">Net / unit</th>
                    <th className="px-3 py-2 text-right">Projected sales</th>
                    <th className="px-3 py-2 text-right">Projected revenue</th>
                    <th className="px-3 py-2 text-right">Projected net</th>
                  </tr>
                </thead>
                <tbody>
                  {projRows.map((r) => (
                    <tr key={r.p.id} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2">{r.p.name}</td>
                      <td className="px-3 py-2 text-right">${fmt(r.net)}</td>
                      <td className="px-3 py-2 text-right">
                        {projMode === "per-item" ? (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder={num(globalRate * horizonDays)}
                            value={num(r.projectedSales)}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setProjPerItem((prev) => ({
                                ...prev,
                                [r.p.id]: Number.isFinite(v) && v >= 0 ? String(v / horizonDays) : "",
                              }));
                            }}
                            className="w-20 px-2 py-1 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs text-right"
                          />
                        ) : (
                          <span>{fmt(r.projectedSales)}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">${fmt(r.projectedRevenue)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-[var(--primary)]">
                        ${fmt(r.projectedNet)}
                      </td>
                    </tr>
                  ))}
                  {projRows.length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-6 text-center text-[var(--text-dim)]">No products to project.</td></tr>
                  )}
                </tbody>
                {projRows.length > 0 && (
                  <tfoot className="border-t border-[var(--border)] font-semibold">
                    <tr>
                      <td className="px-3 py-2" colSpan={2}>Total per {projHorizon}</td>
                      <td className="px-3 py-2 text-right">{fmt(totalSales)}</td>
                      <td className="px-3 py-2 text-right">${fmt(totalRevenue)}</td>
                      <td className="px-3 py-2 text-right text-[var(--primary)]">${fmt(totalNet)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        );
      })()}

      <div className="panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[var(--bg-2)] text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
            <tr>
              <th className="px-3 py-2 text-left font-bold">Product</th>
              <th className="px-3 py-2 text-right font-bold">Our price</th>
              <th className="px-3 py-2 text-right font-bold">Market price</th>
              <th className="px-3 py-2 text-right font-bold">Markup %</th>
              <th className="px-3 py-2 text-right font-bold">Revenue</th>
              <th className="px-3 py-2 text-right font-bold">Affiliate %</th>
              <th className="px-3 py-2 text-right font-bold">Affiliate cut</th>
              <th className="px-3 py-2 text-right font-bold">Net</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.p.id}>
              <tr className="border-t border-[var(--border)] hover:bg-[var(--bg-2)]/40">
                <td className="px-3 py-2 max-w-[260px]">
                  <div className="truncate text-[var(--text)]" title={r.p.name}>{r.p.name}</div>
                  <div className="text-[10px] font-mono text-[var(--text-dim)]">{r.p.id}</div>
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--text)]">${r.ourPrice.toFixed(2)}</td>
                <td className="px-3 py-2 text-right">
                  <input
                    value={markets[r.p.id] ?? r.marketPrice.toFixed(2)}
                    onChange={(e) => setMarketRaw(r.p.id, e.target.value.replace(/[^0-9.]/g, ""))}
                    onKeyDown={onEnterCommit}
                    placeholder="0.00"
                    className="w-20 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-right text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]/60"
                  />
                </td>
                <td className="px-3 py-2 text-right">
                  <input
                    value={r.markupPct.toFixed(1)}
                    onChange={(e) => setMarkupRaw(r.p.id, e.target.value.replace(/[^0-9.\-]/g, ""))}
                    onKeyDown={onEnterCommit}
                    placeholder="0"
                    className={`w-16 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-right focus:outline-none focus:border-[var(--primary)]/60 ${r.markupPct >= 0 ? "text-[var(--text-muted)]" : "text-[#f87171]"}`}
                  />
                </td>
                <td className={`px-3 py-2 text-right font-mono tabular-nums ${r.revenue >= 0 ? "text-[var(--text)]" : "text-[#f87171]"}`}>${r.revenue.toFixed(2)}</td>
                <td className="px-3 py-2 text-right">
                  <input
                    value={affiliates[r.p.id] ?? ""}
                    onChange={(e) => setAffiliateRaw(r.p.id, e.target.value.replace(/[^0-9.]/g, ""))}
                    onKeyDown={onEnterCommit}
                    placeholder="0"
                    className="w-14 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-right text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                  />
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--text-muted)]">${r.commissionDue.toFixed(2)}</td>
                <td className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${r.net >= 0 ? "text-[#4ade80]" : "text-[#f87171]"}`}>${r.net.toFixed(2)}</td>
              </tr>
              {r.boost && (
                <tr className="bg-[var(--bg-2)]/30">
                  <td colSpan={8} className="px-3 py-2">
                    <BoostConfigRow
                      state={r.boost}
                      onChange={(patch) => setBoost(r.p.id, patch)}
                    />
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-[var(--text-dim)]">No products to model.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BoostConfigRow({
  state,
  onChange,
}: {
  state: BoostState;
  onChange: (patch: Partial<BoostState>) => void;
}) {
  const ranks = state.game === "valorant" ? VAL_RANKS : RIV_RANKS_WITH_ETERNITY;
  const pillBase = "tab-pill";
  const pillStyle = { padding: "3px 8px", fontSize: "10px" } as const;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
      <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] mr-1">
        {state.game}
      </span>

      <span className="opacity-70">From</span>
      <select
        value={state.fromR}
        onChange={(e) => onChange({ fromR: e.target.value })}
        className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
      >
        {ranks.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      {state.fromR !== "Eternity" && (
        <select
          value={state.fromD}
          onChange={(e) => onChange({ fromD: Number(e.target.value) })}
          className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
        >
          {[1,2,3].map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      )}

      <span className="opacity-70">→</span>

      <select
        value={state.toR}
        onChange={(e) => onChange({ toR: e.target.value })}
        className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
      >
        {ranks.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      {state.toR !== "Eternity" && (
        <select
          value={state.toD}
          onChange={(e) => onChange({ toD: Number(e.target.value) })}
          className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
        >
          {[1,2,3].map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      )}

      <span className="ml-2 opacity-70">Mode</span>
      <button type="button" className={pillBase} style={pillStyle} data-active={state.mode === "solo"} onClick={() => onChange({ mode: "solo" })}>Solo</button>
      <button type="button" className={pillBase} style={pillStyle} data-active={state.mode === "duo"} onClick={() => onChange({ mode: "duo" })}>Duo</button>

      <span className="ml-2 opacity-70">Addons</span>
      {BOOST_ADDONS.map((a) => {
        const on = state.addons.includes(a.id);
        return (
          <label key={a.id} className="inline-flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={on}
              onChange={() => onChange({
                addons: on ? state.addons.filter((x) => x !== a.id) : [...state.addons, a.id],
              })}
            />
            <span>{a.label} <span className="opacity-60">+{Math.round(a.pct * 100)}%</span></span>
          </label>
        );
      })}
    </div>
  );
}
