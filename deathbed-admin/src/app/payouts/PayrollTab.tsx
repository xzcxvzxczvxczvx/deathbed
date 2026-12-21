"use client";

import { useEffect, useState } from "react";

type Allocation = { id: string; staffAccountId: string; mode: "fixed" | "percent"; value: string; computedUsd: string };
type Period = {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  status: "draft" | "applied";
  revenueUsd: string;
  affiliateCostUsd: string;
  createdAt: string;
  appliedAt: string | null;
  allocations: Allocation[];
};

type Staff = { id: string; name: string };

export default function PayrollTab() {
  const [periods, setPeriods] = useState<Period[] | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function reload() {
    setErr(null);
    try {
      const [pR, sR] = await Promise.all([
        fetch("/api/payouts/payroll", { cache: "no-store" }),
        fetch("/api/staff", { cache: "no-store" }),
      ]);
      if (!pR.ok || !sR.ok) { setErr("Failed to load."); return; }
      const pJ = await pR.json();
      const sJ = await sR.json();
      setPeriods(pJ.periods ?? []);
      setStaff((sJ.staff ?? []).map((x: { id: string; name: string }) => ({ id: x.id, name: x.name })));
      if (!selectedId && pJ.periods?.length > 0) setSelectedId(pJ.periods[0].id);
    } catch { setErr("Network error."); }
  }
  useEffect(() => { reload(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  if (err) return <p className="text-sm text-[#f87171]">{err}</p>;
  if (!periods) return <p className="text-sm text-[var(--text-dim)]">Loading…</p>;

  const selected = periods.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <NewPeriodForm onCreated={(p) => { setPeriods([p, ...periods]); setSelectedId(p.id); }} />

      <div className="flex gap-2 flex-wrap">
        {periods.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={`px-3 py-1.5 rounded-md border text-xs ${selectedId === p.id ? "border-[var(--primary)] text-[var(--text)]" : "border-[var(--border)] text-[var(--text-dim)] hover:border-[var(--primary)]/40"}`}
          >
            {p.label}
            <span className={`ml-2 text-[9px] uppercase tracking-wider ${p.status === "applied" ? "text-emerald-400" : "text-amber-400"}`}>{p.status}</span>
          </button>
        ))}
        {periods.length === 0 && <p className="text-[11px] text-[var(--text-dim)] italic">No payroll periods yet. Create one above.</p>}
      </div>

      {selected && <PeriodDetail period={selected} staff={staff} onChange={reload} />}
    </div>
  );
}

function NewPeriodForm({ onCreated }: { onCreated: (p: Period) => void }) {
  // Default to last 14 days ending today (UTC).
  const today = new Date();
  const fourteenDaysAgo = new Date(today.getTime() - 14 * 86400000);
  const [start, setStart] = useState(fourteenDaysAgo.toISOString().slice(0, 10));
  const [end, setEnd] = useState(today.toISOString().slice(0, 10));
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function create() {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/payouts/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: new Date(start + "T00:00:00Z").toISOString(),
          endDate: new Date(end + "T23:59:59Z").toISOString(),
          label: label.trim() || undefined,
        }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Create failed."); return; }
      onCreated(j.period);
      setLabel("");
    } finally { setBusy(false); }
  }

  return (
    <div className="panel p-3 flex flex-wrap items-end gap-2 text-xs">
      <label className="flex flex-col gap-1">
        <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Start</span>
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">End</span>
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]" />
      </label>
      <label className="flex flex-col gap-1 flex-1 min-w-[180px]">
        <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Label (optional)</span>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="auto: Pay period ending YYYY-MM-DD" className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]" />
      </label>
      <button onClick={create} disabled={busy} className="btn btn-primary text-xs py-2 px-3 disabled:opacity-40">{busy ? "…" : "+ New period"}</button>
      {err && <span className="text-[11px] text-[#f87171]">{err}</span>}
    </div>
  );
}

function PeriodDetail({ period, staff, onChange }: { period: Period; staff: Staff[]; onChange: () => void }) {
  const [allocs, setAllocs] = useState<Allocation[]>(period.allocations);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => { setAllocs(period.allocations); }, [period.allocations]);

  const revenue = Number(period.revenueUsd);
  const affiliateCost = Number(period.affiliateCostUsd);
  const leftover = revenue - affiliateCost;

  const totals = allocs.reduce(
    (acc, a) => {
      const v = Number(a.value);
      const usd = a.mode === "percent" ? (leftover * v) / 100 : v;
      acc.usd += Math.max(0, usd);
      return acc;
    },
    { usd: 0 },
  );
  const remaining = leftover - totals.usd;

  const isApplied = period.status === "applied";

  function nameOf(staffId: string): string {
    return staff.find((s) => s.id === staffId)?.name ?? "(removed)";
  }
  function setRow(allocId: string, patch: Partial<Allocation>) {
    setAllocs(allocs.map((a) => (a.id === allocId ? { ...a, ...patch } : a)));
  }

  async function save() {
    setBusy(true); setErr(null); setOk(null);
    try {
      const r = await fetch(`/api/payouts/payroll/${period.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocations: allocs.map((a) => ({ id: a.id, mode: a.mode, value: Number(a.value) })),
        }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Save failed."); return; }
      setOk("Saved.");
      onChange();
    } finally { setBusy(false); }
  }
  async function apply() {
    if (!confirm(`Apply payroll? Queues $${totals.usd.toFixed(2)} across ${allocs.filter((a) => Number(a.value) > 0).length} staff. This can't be undone.`)) return;
    setBusy(true); setErr(null); setOk(null);
    try {
      // Save current edits first, then apply.
      await fetch(`/api/payouts/payroll/${period.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocations: allocs.map((a) => ({ id: a.id, mode: a.mode, value: Number(a.value) })),
        }),
      });
      const r = await fetch(`/api/payouts/payroll/${period.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apply: true }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Apply failed."); return; }
      setOk("Applied — entries queued for next payout run.");
      onChange();
    } finally { setBusy(false); }
  }
  async function destroy() {
    if (!confirm("Delete this draft period?")) return;
    await fetch(`/api/payouts/payroll/${period.id}`, { method: "DELETE" });
    onChange();
  }

  return (
    <div className="panel p-4 flex flex-col gap-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <Stat label="Window" value={`${period.startDate.slice(0, 10)} → ${period.endDate.slice(0, 10)}`} />
        <Stat label="Revenue" value={`$${revenue.toFixed(2)}`} />
        <Stat label="Affiliate cost" value={`$${affiliateCost.toFixed(2)}`} />
        <Stat label="Leftover" value={`$${leftover.toFixed(2)}`} accent />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
            <tr>
              <th className="text-left py-1">Staff</th>
              <th className="text-left py-1">Mode</th>
              <th className="text-right py-1">Value</th>
              <th className="text-right py-1">Computed</th>
            </tr>
          </thead>
          <tbody>
            {allocs.map((a) => {
              const v = Number(a.value);
              const usd = a.mode === "percent" ? (leftover * v) / 100 : v;
              return (
                <tr key={a.id} className="border-t border-[var(--border)]">
                  <td className="py-1.5">{nameOf(a.staffAccountId)}</td>
                  <td className="py-1.5">
                    <select
                      value={a.mode}
                      disabled={isApplied}
                      onChange={(e) => setRow(a.id, { mode: e.target.value as Allocation["mode"] })}
                      className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-[11px]"
                    >
                      <option value="fixed">Fixed $</option>
                      <option value="percent">% of leftover</option>
                    </select>
                  </td>
                  <td className="py-1.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="number" min="0" step="0.01"
                        value={a.value}
                        disabled={isApplied}
                        onChange={(e) => setRow(a.id, { value: e.target.value })}
                        className="w-24 px-2 py-1 text-right rounded bg-[var(--bg)] border border-[var(--border)] text-[11px]"
                      />
                      <span className="text-[var(--text-dim)]">{a.mode === "percent" ? "%" : "$"}</span>
                    </div>
                  </td>
                  <td className="py-1.5 text-right font-mono">${Math.max(0, usd).toFixed(2)}</td>
                </tr>
              );
            })}
            {allocs.length === 0 && (
              <tr><td colSpan={4} className="py-3 text-center text-[var(--text-dim)] italic">No active staff at create time.</td></tr>
            )}
          </tbody>
          <tfoot className="border-t border-[var(--border)]">
            <tr>
              <td colSpan={3} className="py-2 text-right text-[var(--text-dim)] uppercase tracking-wider text-[10px]">Allocated / Remaining</td>
              <td className="py-2 text-right font-bold">${totals.usd.toFixed(2)} <span className="text-[var(--text-dim)] font-normal">/ ${remaining.toFixed(2)}</span></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {!isApplied && (
        <div className="flex items-center gap-3">
          <button onClick={save} disabled={busy} className="btn btn-secondary text-xs py-2 px-3 disabled:opacity-40">{busy ? "…" : "Save draft"}</button>
          <button onClick={apply} disabled={busy || totals.usd <= 0 || totals.usd > leftover + 0.01} className="btn btn-primary text-xs py-2 px-3 disabled:opacity-40">Apply & queue payouts</button>
          <button onClick={destroy} disabled={busy} className="text-[11px] text-[#f87171] hover:underline ml-auto">Delete draft</button>
          {err && <span className="text-[11px] text-[#f87171]">{err}</span>}
          {ok && <span className="text-[11px] text-emerald-400">{ok}</span>}
        </div>
      )}
      {isApplied && (
        <p className="text-[11px] text-emerald-400">Applied {period.appliedAt ? new Date(period.appliedAt).toLocaleString() : ""}. Entries queued for the next payout run.</p>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`p-2 rounded border ${accent ? "border-[var(--primary)]/30 bg-[var(--primary)]/5" : "border-[var(--border)]"}`}>
      <div className="text-[9px] uppercase tracking-wider text-[var(--text-dim)]">{label}</div>
      <div className={`text-sm font-bold mt-0.5 ${accent ? "text-[var(--primary)]" : ""}`}>{value}</div>
    </div>
  );
}
