"use client";

import { useEffect, useState } from "react";

type Entry = { id: string; amountUsd: string; reason: string | null; createdAt: string };

type Row = {
  staff: {
    id: string; name: string; role: string; prefix: string;
    payoutAddr: string | null; payoutChain: string | null;
    payModel: "none" | "fixed" | "manual";
    payRateUsd: string | null;
    payScheduleKind: "weekly" | "biweekly" | "monthly" | "semimonthly" | null;
    payScheduleAnchor: number | null;
    lastPaidAt: string | null;
  };
  pendingUsd: string;
  pendingEntries: Entry[];
  payoutHistory: Array<{
    id: string; createdAt: string; chain: string; asset: string;
    amountUsd: string; status: string; txHash: string | null;
  }>;
};

const CHAINS: Array<{ value: string; label: string }> = [
  { value: "usdt-trc20", label: "USDT-TRC20" },
  { value: "usdt-erc20", label: "USDT-ERC20" },
  { value: "bnb-bsc", label: "USDT-BEP20 (BSC)" },
  { value: "eth", label: "ETH" },
  { value: "tron", label: "TRX" },
  { value: "sol", label: "SOL" },
  { value: "btc", label: "BTC" },
  { value: "ltc", label: "LTC" },
  { value: "doge", label: "DOGE" },
];

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function WorkPayouts() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function reload() {
    setErr(null);
    try {
      const r = await fetch("/api/payouts/work", { cache: "no-store" });
      if (!r.ok) { setErr("Failed to load."); return; }
      const j = await r.json();
      setRows(j.staff ?? []);
    } catch { setErr("Network error."); }
  }
  useEffect(() => { reload(); }, []);

  if (err) return <p className="text-sm text-[#f87171]">{err}</p>;
  if (!rows) return <p className="text-sm text-[var(--text-dim)]">Loading…</p>;

  const totalOwed = rows.reduce((acc, r) => acc + Number(r.pendingUsd), 0);
  const configured = rows.filter((r) => r.staff.payModel !== "none").length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-6">
        <div className="panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Total queued / next-run</div>
          <div className="text-2xl font-bold mt-0.5">${totalOwed.toFixed(2)}</div>
        </div>
        <div className="panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">On auto-pay</div>
          <div className="text-2xl font-bold mt-0.5">{configured}</div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {rows.length === 0 && <p className="text-sm text-[var(--text-dim)] italic">No active staff.</p>}
        {rows.map((r) => <StaffCard key={r.staff.id} row={r} onChange={reload} />)}
      </div>
    </div>
  );
}

function StaffCard({ row, onChange }: { row: Row; onChange: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const s = row.staff;
  const hasPayout = !!s.payoutAddr && !!s.payoutChain;
  const owe = Number(row.pendingUsd);

  return (
    <div className={`panel ${owe > 0 && s.payModel !== "none" ? "border-[var(--primary)]/30" : ""}`}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-3 p-3 hover:bg-[var(--bg-2)]/40 transition"
      >
        <div className="flex items-center gap-4">
          <span className="text-[var(--text-dim)] text-xs">{expanded ? "▼" : "▶"}</span>
          <div className="text-left">
            <div className="font-semibold">{s.name} <span className="text-[var(--text-dim)] text-[10px] font-mono ml-1">···· {s.prefix}</span></div>
            <div className="text-[11px] text-[var(--text-dim)]">
              <PayModelBadge model={s.payModel} />
              {s.payModel === "fixed" && s.payRateUsd && <span className="ml-2">${s.payRateUsd} · {scheduleLabel(s.payScheduleKind, s.payScheduleAnchor)}</span>}
              {!hasPayout && s.payModel !== "none" && <span className="ml-2 text-amber-400">no payout addr</span>}
            </div>
          </div>
        </div>
        {s.payModel !== "none" && (
          <div className="text-right">
            <div className={`text-base font-bold ${owe > 0 ? "text-[var(--primary)]" : "text-[var(--text-dim)]"}`}>${row.pendingUsd}</div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">
              {s.payModel === "manual" ? `${row.pendingEntries.length} entr${row.pendingEntries.length === 1 ? "y" : "ies"}` : "next run"}
            </div>
          </div>
        )}
      </button>

      {expanded && (
        <div className="border-t border-[var(--border)] p-4 flex flex-col gap-5">
          <PaySettingsForm row={row} onChange={onChange} />
          {s.payModel === "manual" && <ManualEntriesEditor row={row} onChange={onChange} />}
          {row.payoutHistory.length > 0 && <HistoryTable history={row.payoutHistory} />}
        </div>
      )}
    </div>
  );
}

function PayModelBadge({ model }: { model: "none" | "fixed" | "manual" }) {
  const styles: Record<string, string> = {
    none: "bg-[var(--bg-2)] text-[var(--text-dim)]",
    fixed: "bg-emerald-500/15 text-emerald-300",
    manual: "bg-amber-500/15 text-amber-300",
  };
  const labels: Record<string, string> = { none: "no auto-pay", fixed: "fixed schedule", manual: "manual queue" };
  return (
    <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold ${styles[model]}`}>
      {labels[model]}
    </span>
  );
}

function scheduleLabel(kind: string | null, anchor: number | null): string {
  if (!kind) return "";
  if (kind === "weekly") return `every ${DAYS[anchor ?? 1]}`;
  if (kind === "biweekly") return `every other ${DAYS[anchor ?? 1]}`;
  if (kind === "monthly") return `on the ${ordinal(anchor ?? 1)}`;
  if (kind === "semimonthly") return "on the 1st and 15th";
  return kind;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function PaySettingsForm({ row, onChange }: { row: Row; onChange: () => void }) {
  const s = row.staff;
  const [model, setModel] = useState(s.payModel);
  const [rate, setRate] = useState(s.payRateUsd ?? "");
  const [scheduleKind, setScheduleKind] = useState(s.payScheduleKind ?? "biweekly");
  const [scheduleAnchor, setScheduleAnchor] = useState(s.payScheduleAnchor ?? 5); // default Friday
  const [chain, setChain] = useState(s.payoutChain ?? "usdt-trc20");
  const [addr, setAddr] = useState(s.payoutAddr ?? "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  async function save() {
    setSaving(true); setErr(null); setOk(false);
    try {
      const r = await fetch(`/api/staff/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payModel: model,
          payRateUsd: model === "fixed" && rate ? Number(rate) : null,
          payScheduleKind: model === "fixed" ? scheduleKind : null,
          payScheduleAnchor: model === "fixed" ? scheduleAnchor : null,
          payoutChain: chain,
          payoutAddr: addr.trim() || null,
        }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Save failed."); return; }
      setOk(true);
      onChange();
    } finally { setSaving(false); }
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold">Pay settings</h3>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Pay model</span>
          <select value={model} onChange={(e) => setModel(e.target.value as typeof model)} className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]">
            <option value="none">None (don&apos;t auto-pay)</option>
            <option value="fixed">Fixed periodic salary</option>
            <option value="manual">Manual entries queue</option>
          </select>
        </label>

        {model === "fixed" && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Amount (USD)</span>
              <input type="number" step="0.01" min="0" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="2000" className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Schedule</span>
              <div className="flex gap-1">
                <select value={scheduleKind} onChange={(e) => setScheduleKind(e.target.value as typeof scheduleKind)} className="flex-1 px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]">
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Every 2 weeks</option>
                  <option value="monthly">Monthly</option>
                  <option value="semimonthly">1st &amp; 15th</option>
                </select>
                {(scheduleKind === "weekly" || scheduleKind === "biweekly") && (
                  <select value={scheduleAnchor} onChange={(e) => setScheduleAnchor(Number(e.target.value))} className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]">
                    {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                )}
                {scheduleKind === "monthly" && (
                  <input type="number" min={1} max={28} value={scheduleAnchor} onChange={(e) => setScheduleAnchor(Math.max(1, Math.min(28, Number(e.target.value))))} className="w-16 px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]" />
                )}
              </div>
            </label>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Payout chain</span>
          <select value={chain} onChange={(e) => setChain(e.target.value)} className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]">
            {CHAINS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 md:col-span-2">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Payout address</span>
          <input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="paste their wallet address" spellCheck={false} className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px]" />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={save} disabled={saving} className="btn btn-primary text-xs py-2 px-4 disabled:opacity-40">
          {saving ? "Saving…" : "Save"}
        </button>
        {err && <span className="text-[11px] text-[#f87171]">{err}</span>}
        {ok && <span className="text-[11px] text-emerald-400">Saved.</span>}
      </div>
    </div>
  );
}

function ManualEntriesEditor({ row, onChange }: { row: Row; onChange: () => void }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function add() {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) { setErr("Amount must be > 0"); return; }
    setBusy(true); setErr(null);
    try {
      const r = await fetch(`/api/staff/${row.staff.id}/pending-entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountUsd: n, reason: reason.trim() || null }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Add failed."); return; }
      setAmount(""); setReason("");
      onChange();
    } finally { setBusy(false); }
  }

  async function remove(entryId: string) {
    if (!confirm("Remove this queued entry?")) return;
    const r = await fetch(`/api/staff/${row.staff.id}/pending-entries/${entryId}`, { method: "DELETE" });
    if (r.ok) onChange();
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold">Pending entries</h3>
      <div className="flex items-stretch gap-2 text-xs">
        <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$ amount" className="w-32 px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]" />
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="reason (optional)" className="flex-1 px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)]" />
        <button onClick={add} disabled={busy || !amount} className="btn btn-primary text-xs px-3 disabled:opacity-40">{busy ? "…" : "+ Add"}</button>
      </div>
      {err && <p className="text-[11px] text-[#f87171]">{err}</p>}
      {row.pendingEntries.length === 0 ? (
        <p className="text-[11px] text-[var(--text-dim)] italic">No queued entries.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
              <tr><th className="text-left py-1">Date</th><th className="text-right py-1">$</th><th className="text-left py-1">Reason</th><th></th></tr>
            </thead>
            <tbody>
              {row.pendingEntries.map((e) => (
                <tr key={e.id} className="border-t border-[var(--border)]">
                  <td className="py-1 text-[var(--text-dim)] whitespace-nowrap">{new Date(e.createdAt).toLocaleDateString()}</td>
                  <td className="py-1 text-right font-mono">${e.amountUsd}</td>
                  <td className="py-1">{e.reason ?? <span className="text-[var(--text-dim)] italic">—</span>}</td>
                  <td className="py-1 text-right">
                    <button onClick={() => remove(e.id)} className="text-[#f87171] hover:underline text-[10px]">remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function HistoryTable({ history }: { history: Row["payoutHistory"] }) {
  return (
    <div>
      <h3 className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold mb-1">Payout history</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead className="text-[var(--text-dim)]">
            <tr><th className="text-left py-1">Date</th><th className="text-left py-1">Chain</th><th className="text-right py-1">$</th><th className="text-left py-1">Status</th><th className="text-left py-1">Tx</th></tr>
          </thead>
          <tbody>
            {history.map((p) => (
              <tr key={p.id} className="border-t border-[var(--border)]">
                <td className="py-1 text-[var(--text-dim)] whitespace-nowrap">{new Date(p.createdAt).toLocaleDateString()}</td>
                <td className="py-1">{p.asset} <span className="text-[var(--text-dim)]">({p.chain})</span></td>
                <td className="py-1 text-right">${p.amountUsd}</td>
                <td className="py-1">{p.status}</td>
                <td className="py-1 font-mono text-[10px] truncate max-w-[160px]" title={p.txHash ?? ""}>{p.txHash ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
