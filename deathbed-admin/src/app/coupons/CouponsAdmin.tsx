"use client";

import { Fragment, useEffect, useState } from "react";

type Redemption = {
  id: string;
  orderId: string;
  couponCode?: string;
  customerEmail: string | null;
  discountApplied: string;
  affiliateCommission: string | null;
  confirmed: boolean;
  createdAt: string;
  confirmedAt: string | null;
  orderTotal: string | null;
  productName: string | null;
  orderStatus: string | null;
};

type Affiliate = {
  id: string;
  name: string;
  email: string | null;
  payoutAddr: string | null;
  commissionPct: string | null;
  notes: string | null;
  createdAt: string;
  confirmedSales: number;
  confirmedEarned: string;
  pendingEarned: string;
};

type Coupon = {
  id: string;
  code: string;
  discountType: "percent" | "fixed";
  discountValue: string;
  affiliateId: string | null;
  affiliateName: string | null;
  commissionPctOverride: string | null;
  maxRedemptions: number | null;
  redeemedCount: number;
  minSubtotal: string | null;
  active: boolean;
  expiresAt: string | null;
  notes: string | null;
  createdAt: string;
  confirmedRedemptions: number;
  confirmedRevenue: string;
};

export default function CouponsAdmin() {
  const [affiliates, setAffiliates] = useState<Affiliate[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function reload() {
    setLoading(true);
    setErr(null);
    try {
      const [aR, cR] = await Promise.all([
        fetch("/api/affiliates", { cache: "no-store" }),
        fetch("/api/coupons", { cache: "no-store" }),
      ]);
      const aJ = await aR.json();
      const cJ = await cR.json();
      setAffiliates(aJ.affiliates ?? []);
      setCoupons(cJ.coupons ?? []);
    } catch (e: any) {
      setErr(e?.message ?? "Failed to load.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { reload(); }, []);

  return (
    <div className="flex flex-col gap-8">
      {err && <p className="text-sm text-[#f87171]">{err}</p>}
      <AffiliatesSection affiliates={affiliates} onChange={reload} loading={loading} />
      <CouponsSection coupons={coupons} affiliates={affiliates} onChange={reload} loading={loading} />
      <EventLogSection />
    </div>
  );
}

// ── Append-only audit log ─────────────────────────────────────

type AdminEvent = {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  meta: Record<string, unknown>;
  createdAt: string;
};

const EVENT_TYPE_GROUPS: { label: string; types: string[] }[] = [
  { label: "All", types: [] },
  { label: "Coupons", types: ["coupon_create", "coupon_update", "coupon_delete"] },
  { label: "Affiliates", types: ["affiliate_create", "affiliate_update", "affiliate_delete"] },
  { label: "Redemptions", types: ["redemption", "redemption_confirmed"] },
];

// Subfilters that appear under a group when that group is selected. Keys
// here mirror the EVENT_TYPE_GROUPS[].label of the parent group.
const REDEMPTION_SUBFILTERS: { label: string; types: string[] }[] = [
  { label: "All", types: ["redemption", "redemption_confirmed"] },
  { label: "Used (pending)", types: ["redemption"] },
  { label: "Confirmed", types: ["redemption_confirmed"] },
];

function EventLogSection() {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [activeGroup, setActiveGroup] = useState(0);
  const [activeRedemptionSub, setActiveRedemptionSub] = useState(0);
  const [debouncedQ, setDebouncedQ] = useState("");
  const activeGroupLabel = EVENT_TYPE_GROUPS[activeGroup]?.label;
  // Reset the sub-filter whenever the parent group changes so we don't
  // carry a stale "Confirmed" filter into the Coupons group.
  useEffect(() => { setActiveRedemptionSub(0); }, [activeGroup]);

  // Debounce so we don't hit the API on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (debouncedQ) params.set("q", debouncedQ);
    let types: string[] = EVENT_TYPE_GROUPS[activeGroup]?.types ?? [];
    if (activeGroupLabel === "Redemptions") {
      types = REDEMPTION_SUBFILTERS[activeRedemptionSub]?.types ?? types;
    }
    if (types.length > 0) params.set("type", types.join(","));
    fetch(`/api/admin-events?${params}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (alive) setEvents(j.events ?? []); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [debouncedQ, activeGroup, activeGroupLabel, activeRedemptionSub]);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Activity log</h2>
      <div className="flex flex-wrap items-center gap-2">
        {EVENT_TYPE_GROUPS.map((g, i) => (
          <button
            key={g.label}
            type="button"
            onClick={() => setActiveGroup(i)}
            data-active={activeGroup === i}
            className="tab-pill"
            style={{ padding: "4px 10px", fontSize: "11px" }}
          >
            {g.label}
          </button>
        ))}
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search summary / code / email / id…"
          className="ml-auto px-3 py-1.5 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs w-72 focus:outline-none focus:border-[var(--primary)]/60"
        />
      </div>
      {activeGroupLabel === "Redemptions" && (
        <div className="flex flex-wrap items-center gap-1.5 pl-3">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] mr-1">Filter</span>
          {REDEMPTION_SUBFILTERS.map((s, i) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setActiveRedemptionSub(i)}
              data-active={activeRedemptionSub === i}
              className="tab-pill"
              style={{ padding: "3px 8px", fontSize: "10px" }}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      <div className="panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[var(--bg-2)] text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
            <tr>
              <th className="px-3 py-2 text-left"></th>
              <th className="px-3 py-2 text-left">When</th>
              <th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Summary</th>
              <th className="px-3 py-2 text-left">Entity</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <EventRow key={e.id} e={e} />
            ))}
            {!loading && events.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-[var(--text-dim)]">
                {debouncedQ ? "No events match that search." : "No events yet."}
              </td></tr>
            )}
            {loading && events.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-[var(--text-dim)]">Loading…</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function EventRow({ e }: { e: AdminEvent }) {
  const [open, setOpen] = useState(false);
  // Format the meta object into a flat key/value list. Skip null/empty.
  const entries = Object.entries(e.meta ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== "");
  return (
    <Fragment>
      <tr className="border-t border-[var(--border)] align-top cursor-pointer hover:bg-[var(--bg-2)]/50" onClick={() => setOpen((v) => !v)}>
        <td className="px-3 py-2 text-[var(--text-dim)] text-[10px]">{open ? "▼" : "▶"}</td>
        <td className="px-3 py-2 whitespace-nowrap text-[var(--text-muted)]">
          {new Date(e.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
        </td>
        <td className="px-3 py-2"><EventTypeBadge type={e.eventType} /></td>
        <td className="px-3 py-2 text-[var(--text)]">{e.summary}</td>
        <td className="px-3 py-2 font-mono text-[10px] text-[var(--text-dim)]">
          {e.entityType}{e.entityId ? ` ${e.entityId.slice(0, 8)}` : ""}
        </td>
      </tr>
      {open && (
        <tr className="bg-[var(--bg)]/50">
          <td></td>
          <td colSpan={4} className="px-3 py-3">
            {entries.length === 0 ? (
              <p className="text-[10px] text-[var(--text-dim)] italic">No additional details.</p>
            ) : (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-[11px]">
                {entries.map(([k, v]) => (
                  <DetailRow key={k} label={k}>
                    {typeof v === "object" ? JSON.stringify(v) : String(v)}
                  </DetailRow>
                ))}
                <DetailRow label="Full id">{e.entityId ?? "—"}</DetailRow>
                <DetailRow label="Event id">{e.id}</DetailRow>
              </dl>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  );
}

function EventTypeBadge({ type }: { type: string }) {
  // Color by what kind of mutation it was — create=green, delete=red,
  // update=blue, redemption=amber, confirmed=green.
  const color =
    type.endsWith("_create") || type === "redemption_confirmed" ? "#4ade80" :
    type.endsWith("_delete") ? "#f87171" :
    type === "redemption" ? "#fbbf24" :
    type.endsWith("_update") ? "#60a5fa" :
    "var(--text-muted)";
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[10px] uppercase tracking-wider"
      style={{ color, border: `1px solid ${color}33`, background: `${color}10` }}
    >
      {type}
    </span>
  );
}

// ── Affiliates ────────────────────────────────────────────────

function AffiliatesSection({
  affiliates, onChange, loading,
}: { affiliates: Affiliate[]; onChange: () => void; loading: boolean }) {
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: "", email: "", payoutAddr: "", commissionPct: "", notes: "", createLogin: true });
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ name: string; formatted: string; raw: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function create() {
    setSubmitting(true); setErr(null);
    try {
      const r = await fetch("/api/affiliates", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Failed."); return; }
      if (j.accountNumber) {
        setRevealed({ name: draft.name, formatted: j.accountNumberFormatted, raw: j.accountNumber });
      }
      setDraft({ name: "", email: "", payoutAddr: "", commissionPct: "", notes: "", createLogin: true });
      setCreating(false);
      onChange();
    } catch { setErr("Network error."); }
    finally { setSubmitting(false); }
  }

  function copyNumber() {
    if (!revealed) return;
    navigator.clipboard.writeText(revealed.raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Affiliates</h2>
        {!creating && (
          <button onClick={() => setCreating(true)} className="text-xs font-semibold px-3 py-1.5 rounded-md border border-[var(--border)] hover:border-[var(--primary)]/40">
            + New affiliate
          </button>
        )}
      </div>

      {revealed && (
        <div className="panel p-4 border border-[#4ade80]/40 bg-[#4ade80]/5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#4ade80] font-bold">
              {revealed.name}&apos;s sign-in number — copy now, won&apos;t be shown again
            </p>
            <p className="font-mono text-2xl mt-1 tracking-widest">{revealed.formatted}</p>
            <p className="text-[11px] text-[var(--text-dim)] mt-1">They sign in at deathbed-affiliate.vercel.app.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={copyNumber} className="btn btn-primary text-xs py-2 px-3">
              {copied ? "Copied" : "Copy"}
            </button>
            <button type="button" onClick={() => setRevealed(null)} className="btn btn-secondary text-xs py-2 px-3">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {creating && (
        <div className="panel p-4 flex flex-col gap-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <Input label="Name *" value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
            <Input label="Email" value={draft.email} onChange={(v) => setDraft({ ...draft, email: v })} />
            <Input label="Payout address" value={draft.payoutAddr} onChange={(v) => setDraft({ ...draft, payoutAddr: v })} />
            <Input label="Commission % (default)" value={draft.commissionPct} onChange={(v) => setDraft({ ...draft, commissionPct: v })} placeholder="e.g. 10" />
          </div>
          <Input label="Notes" value={draft.notes} onChange={(v) => setDraft({ ...draft, notes: v })} />
          <label className="flex items-center gap-2 text-xs text-[var(--text-muted)] mt-1">
            <input
              type="checkbox"
              checked={draft.createLogin}
              onChange={(e) => setDraft({ ...draft, createLogin: e.target.checked })}
            />
            <span>Mint a sign-in account for the affiliate panel (shows a 16-digit number once)</span>
          </label>
          {err && <p className="text-xs text-[#f87171]">{err}</p>}
          <div className="flex gap-2">
            <button onClick={create} disabled={submitting || !draft.name.trim()} className="btn btn-primary text-xs py-2 px-3 disabled:opacity-40">
              {submitting ? "…" : "Create"}
            </button>
            <button onClick={() => { setCreating(false); setErr(null); }} className="btn btn-secondary text-xs py-2 px-3">Cancel</button>
          </div>
        </div>
      )}

      <div className="panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[var(--bg-2)] text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
            <tr>
              <th className="px-3 py-2 text-left">Name</th>
              <th className="px-3 py-2 text-left">Email</th>
              <th className="px-3 py-2 text-left">Payout addr</th>
              <th className="px-3 py-2 text-right">Default %</th>
              <th className="px-3 py-2 text-right">Sales</th>
              <th className="px-3 py-2 text-right">Earned</th>
              <th className="px-3 py-2 text-right">Pending</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {affiliates.map((a) => (
              <AffiliateRow key={a.id} a={a} onChange={onChange} />
            ))}
            {!loading && affiliates.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-[var(--text-dim)]">No affiliates yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AffiliateRow({ a, onChange }: { a: Affiliate; onChange: () => void }) {
  const [pending, setPending] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [history, setHistory] = useState<Redemption[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  async function save(patch: Partial<Affiliate>) {
    setPending(true);
    try {
      await fetch(`/api/affiliates/${a.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch),
      });
      onChange();
    } finally { setPending(false); }
  }
  async function remove() {
    if (!confirm(`Delete affiliate "${a.name}"? Their coupons must be reassigned first.`)) return;
    const r = await fetch(`/api/affiliates/${a.id}`, { method: "DELETE" });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error ?? "Delete failed."); return; }
    onChange();
  }
  async function toggleExpanded() {
    const next = !expanded;
    setExpanded(next);
    if (next && !history) {
      setHistoryLoading(true);
      try {
        const r = await fetch(`/api/affiliates/${a.id}/redemptions`, { cache: "no-store" });
        const j = await r.json();
        setHistory(j.redemptions ?? []);
      } finally { setHistoryLoading(false); }
    }
  }
  return (
    <Fragment>
      <tr className="border-t border-[var(--border)]">
        <td className="px-3 py-2 font-semibold">
          <button onClick={toggleExpanded} className="inline-flex items-center gap-1.5 hover:text-[var(--primary)]" title="Show order history">
            <span className="text-[var(--text-dim)] text-[10px]">{expanded ? "▼" : "▶"}</span>
            {a.name}
          </button>
        </td>
        <td className="px-3 py-2 text-[var(--text-muted)]">{a.email ?? "—"}</td>
        <td className="px-3 py-2 font-mono text-[10px] text-[var(--text-muted)]">{a.payoutAddr ?? "—"}</td>
        <td className="px-3 py-2 text-right">
          <CellInput value={a.commissionPct ?? ""} onCommit={(v) => save({ commissionPct: v as any })} />
        </td>
        <td className="px-3 py-2 text-right font-mono">{a.confirmedSales}</td>
        <td className="px-3 py-2 text-right font-mono text-[#4ade80]">${Number(a.confirmedEarned).toFixed(2)}</td>
        <td className="px-3 py-2 text-right font-mono text-[#fbbf24]">${Number(a.pendingEarned).toFixed(2)}</td>
        <td className="px-3 py-2 text-right">
          <button onClick={remove} disabled={pending} className="text-[var(--text-dim)] hover:text-[#f87171] text-xs">×</button>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-[var(--bg-2)]/30">
          <td colSpan={8} className="px-3 py-3">
            <RedemptionsHistory
              rows={history}
              loading={historyLoading}
              empty="No orders credited to this affiliate yet."
              showCoupon
            />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

// ── Coupons ───────────────────────────────────────────────────

function CouponsSection({
  coupons, affiliates, onChange, loading,
}: { coupons: Coupon[]; affiliates: Affiliate[]; onChange: () => void; loading: boolean }) {
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({
    code: "", discountType: "percent" as "percent" | "fixed", discountValue: "10",
    affiliateId: "", commissionPctOverride: "", maxRedemptions: "", minSubtotal: "",
    expiresAt: "", notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function create() {
    setSubmitting(true); setErr(null);
    try {
      const r = await fetch("/api/coupons", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          affiliateId: draft.affiliateId || null,
          expiresAt: draft.expiresAt || null,
        }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Failed."); return; }
      setDraft({ code: "", discountType: "percent", discountValue: "10", affiliateId: "", commissionPctOverride: "", maxRedemptions: "", minSubtotal: "", expiresAt: "", notes: "" });
      setCreating(false);
      onChange();
    } catch { setErr("Network error."); }
    finally { setSubmitting(false); }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Coupons</h2>
        {!creating && (
          <button onClick={() => setCreating(true)} className="text-xs font-semibold px-3 py-1.5 rounded-md border border-[var(--border)] hover:border-[var(--primary)]/40">
            + New coupon
          </button>
        )}
      </div>

      {creating && (
        <div className="panel p-4 flex flex-col gap-2">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <Input label="Code *" value={draft.code} onChange={(v) => setDraft({ ...draft, code: v.toUpperCase() })} />
            <Select label="Discount type" value={draft.discountType} onChange={(v) => setDraft({ ...draft, discountType: v as "percent" | "fixed" })} options={[
              { value: "percent", label: "Percent (%)" },
              { value: "fixed", label: "Fixed ($)" },
            ]} />
            <Input label="Discount value *" value={draft.discountValue} onChange={(v) => setDraft({ ...draft, discountValue: v })} placeholder="10" />
            <Select label="Affiliate" value={draft.affiliateId} onChange={(v) => setDraft({ ...draft, affiliateId: v })} options={[
              { value: "", label: "— none —" },
              ...affiliates.map((a) => ({ value: a.id, label: a.name })),
            ]} />
            <Input label="Commission % override" value={draft.commissionPctOverride} onChange={(v) => setDraft({ ...draft, commissionPctOverride: v })} placeholder="(uses affiliate default)" />
            <Input label="Max redemptions" value={draft.maxRedemptions} onChange={(v) => setDraft({ ...draft, maxRedemptions: v })} placeholder="(unlimited)" />
            <Input label="Min subtotal $" value={draft.minSubtotal} onChange={(v) => setDraft({ ...draft, minSubtotal: v })} placeholder="(none)" />
            <Input label="Expires at (ISO)" value={draft.expiresAt} onChange={(v) => setDraft({ ...draft, expiresAt: v })} placeholder="2026-12-31" />
          </div>
          <Input label="Notes" value={draft.notes} onChange={(v) => setDraft({ ...draft, notes: v })} />
          {err && <p className="text-xs text-[#f87171]">{err}</p>}
          <div className="flex gap-2">
            <button onClick={create} disabled={submitting || !draft.code.trim() || !draft.discountValue.trim()} className="btn btn-primary text-xs py-2 px-3 disabled:opacity-40">
              {submitting ? "…" : "Create"}
            </button>
            <button onClick={() => { setCreating(false); setErr(null); }} className="btn btn-secondary text-xs py-2 px-3">Cancel</button>
          </div>
        </div>
      )}

      <div className="panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[var(--bg-2)] text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
            <tr>
              <th className="px-3 py-2 text-left">Code</th>
              <th className="px-3 py-2 text-left">Discount</th>
              <th className="px-3 py-2 text-left">Affiliate</th>
              <th className="px-3 py-2 text-right">Used</th>
              <th className="px-3 py-2 text-right">Confirmed</th>
              <th className="px-3 py-2 text-right">Revenue</th>
              <th className="px-3 py-2 text-center">Active</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((c) => (
              <CouponRow key={c.id} c={c} affiliates={affiliates} onChange={onChange} />
            ))}
            {!loading && coupons.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-[var(--text-dim)]">No coupons yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CouponRow({ c, affiliates, onChange }: { c: Coupon; affiliates: Affiliate[]; onChange: () => void }) {
  const [pending, setPending] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [history, setHistory] = useState<Redemption[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  async function save(patch: Record<string, unknown>) {
    setPending(true);
    try {
      await fetch(`/api/coupons/${c.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch),
      });
      onChange();
    } finally { setPending(false); }
  }
  async function remove() {
    if (!confirm(`Delete coupon "${c.code}"?`)) return;
    const r = await fetch(`/api/coupons/${c.id}`, { method: "DELETE" });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error ?? "Delete failed."); return; }
    onChange();
  }
  async function toggleExpanded() {
    const next = !expanded;
    setExpanded(next);
    if (next && !history) {
      setHistoryLoading(true);
      try {
        const r = await fetch(`/api/coupons/${c.id}/redemptions`, { cache: "no-store" });
        const j = await r.json();
        setHistory(j.redemptions ?? []);
      } finally { setHistoryLoading(false); }
    }
  }
  const valueLabel = c.discountType === "percent"
    ? `${Number(c.discountValue)}%`
    : `$${Number(c.discountValue).toFixed(2)}`;
  return (
    <Fragment>
      <tr className="border-t border-[var(--border)]">
        <td className="px-3 py-2 font-mono font-bold">
          <button onClick={toggleExpanded} className="inline-flex items-center gap-1.5 hover:text-[var(--primary)]" title="Show order history">
            <span className="text-[var(--text-dim)] text-[10px]">{expanded ? "▼" : "▶"}</span>
            {c.code}
          </button>
        </td>
        <td className="px-3 py-2">{valueLabel}<span className="text-[10px] text-[var(--text-dim)] ml-1">{c.discountType}</span></td>
        <td className="px-3 py-2 text-[var(--text-muted)]">
          <select
            value={c.affiliateId ?? ""}
            onChange={(e) => save({ affiliateId: e.target.value || null })}
            disabled={pending}
            className="bg-transparent border border-[var(--border)] rounded px-1 py-0.5 text-xs"
          >
            <option value="">— none —</option>
            {affiliates.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </td>
        <td className="px-3 py-2 text-right font-mono">{c.redeemedCount}{c.maxRedemptions != null && <span className="text-[var(--text-dim)]"> / {c.maxRedemptions}</span>}</td>
        <td className="px-3 py-2 text-right font-mono text-[#4ade80]">{c.confirmedRedemptions}</td>
        <td className="px-3 py-2 text-right font-mono">${Number(c.confirmedRevenue).toFixed(2)}</td>
        <td className="px-3 py-2 text-center">
          <input
            type="checkbox"
            checked={c.active}
            onChange={(e) => save({ active: e.target.checked })}
            disabled={pending}
          />
        </td>
        <td className="px-3 py-2 text-right">
          <button onClick={remove} disabled={pending} className="text-[var(--text-dim)] hover:text-[#f87171] text-xs">×</button>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-[var(--bg-2)]/30">
          <td colSpan={8} className="px-3 py-3">
            <RedemptionsHistory
              rows={history}
              loading={historyLoading}
              empty="No redemptions yet."
              showCoupon={false}
            />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

function RedemptionsHistory({
  rows, loading, empty, showCoupon,
}: { rows: Redemption[] | null; loading: boolean; empty: string; showCoupon: boolean }) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  function toggle(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  if (loading) return <p className="text-[11px] text-[var(--text-dim)] px-1">Loading…</p>;
  if (!rows || rows.length === 0) return <p className="text-[11px] text-[var(--text-dim)] italic px-1">{empty}</p>;
  return (
    <table className="w-full text-[11px]">
      <thead className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">
        <tr>
          <th className="px-2 py-1 text-left"></th>
          <th className="px-2 py-1 text-left">When</th>
          <th className="px-2 py-1 text-left">Order</th>
          {showCoupon && <th className="px-2 py-1 text-left">Code</th>}
          <th className="px-2 py-1 text-left">Product</th>
          <th className="px-2 py-1 text-left">Customer</th>
          <th className="px-2 py-1 text-right">Total</th>
          <th className="px-2 py-1 text-right">Discount</th>
          <th className="px-2 py-1 text-right">Commission</th>
          <th className="px-2 py-1 text-center">Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const open = expandedIds.has(r.id);
          const colSpan = showCoupon ? 10 : 9;
          return (
            <Fragment key={r.id}>
              <tr className="border-t border-[var(--border)]/50 cursor-pointer hover:bg-[var(--bg-2)]/50" onClick={() => toggle(r.id)}>
                <td className="px-2 py-1 text-[var(--text-dim)] text-[10px]">{open ? "▼" : "▶"}</td>
                <td className="px-2 py-1 text-[var(--text-muted)] whitespace-nowrap">
                  {new Date(r.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </td>
                <td className="px-2 py-1 font-mono text-[10px] text-[var(--text-dim)]">{r.orderId.slice(0, 8)}</td>
                {showCoupon && <td className="px-2 py-1 font-mono">{r.couponCode ?? "—"}</td>}
                <td className="px-2 py-1 text-[var(--text-muted)] max-w-[200px] truncate" title={r.productName ?? ""}>{r.productName ?? "—"}</td>
                <td className="px-2 py-1 text-[var(--text-muted)]">{r.customerEmail ?? "anon"}</td>
                <td className="px-2 py-1 text-right font-mono whitespace-nowrap">
                  {r.orderTotal ? (
                    <>
                      <span className="text-[var(--text-dim)] line-through mr-1">
                        ${(Number(r.orderTotal) + Number(r.discountApplied)).toFixed(2)}
                      </span>
                      <span>${Number(r.orderTotal).toFixed(2)}</span>
                    </>
                  ) : "—"}
                </td>
                <td className="px-2 py-1 text-right font-mono text-[#fbbf24]">−${Number(r.discountApplied).toFixed(2)}</td>
                <td className="px-2 py-1 text-right font-mono">
                  {r.affiliateCommission != null ? `$${Number(r.affiliateCommission).toFixed(2)}` : "—"}
                </td>
                <td className="px-2 py-1 text-center">
                  {r.confirmed ? (
                    <span className="text-[10px] uppercase tracking-wider text-[#4ade80]">Confirmed</span>
                  ) : (
                    <span className="text-[10px] uppercase tracking-wider text-[#fbbf24]">Pending</span>
                  )}
                </td>
              </tr>
              {open && (
                <tr className="bg-[var(--bg)]/50">
                  <td></td>
                  <td colSpan={colSpan - 1} className="px-3 py-3">
                    <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-[11px]">
                      <DetailRow label="Redemption id">{r.id}</DetailRow>
                      <DetailRow label="Order id">{r.orderId}</DetailRow>
                      <DetailRow label="Product (full)">{r.productName ?? "—"}</DetailRow>
                      <DetailRow label="Order status">{r.orderStatus ?? "—"}</DetailRow>
                      <DetailRow label="Customer">{r.customerEmail ?? "anon"}</DetailRow>
                      <DetailRow label="Code used">{r.couponCode ?? "—"}</DetailRow>
                      <DetailRow label="Subtotal (before discount)">
                        {r.orderTotal ? `$${(Number(r.orderTotal) + Number(r.discountApplied)).toFixed(2)}` : "—"}
                      </DetailRow>
                      <DetailRow label="Discount applied">−${Number(r.discountApplied).toFixed(2)}</DetailRow>
                      <DetailRow label="Order total (after discount)">{r.orderTotal ? `$${Number(r.orderTotal).toFixed(2)}` : "—"}</DetailRow>
                      <DetailRow label="Affiliate commission">{r.affiliateCommission != null ? `$${Number(r.affiliateCommission).toFixed(2)}` : "—"}</DetailRow>
                      <DetailRow label="Created at">{new Date(r.createdAt).toLocaleString()}</DetailRow>
                      <DetailRow label="Confirmed at">{r.confirmedAt ? new Date(r.confirmedAt).toLocaleString() : "—"}</DetailRow>
                    </dl>
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-[var(--border)]/30 py-1">
      <dt className="text-[var(--text-dim)] uppercase tracking-wider text-[10px]">{label}</dt>
      <dd className="text-[var(--text)] font-mono text-[10px] text-right break-all">{children}</dd>
    </div>
  );
}

// ── small UI helpers ──────────────────────────────────────────

function Input({ label, value, onChange, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] focus:outline-none focus:border-[var(--primary)]/60"
      />
    </label>
  );
}
function Select({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] focus:outline-none focus:border-[var(--primary)]/60"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
function CellInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  return (
    <input
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v !== value) onCommit(v); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur(); }}
      className="w-14 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-right focus:outline-none focus:border-[var(--primary)]/60"
    />
  );
}
