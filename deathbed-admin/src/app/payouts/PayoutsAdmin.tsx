"use client";

import { useEffect, useState } from "react";
import TurnkeyWallets from "./TurnkeyWallets";
import WorkPayouts from "./WorkPayouts";
import PayrollTab from "./PayrollTab";

type Row = {
  affiliate: { id: string; name: string; email: string | null; payoutChain: string | null; payoutAddr: string | null };
  pendingUsd: string;
  pendingCount: number;
  pendingRedemptions: Array<{ id: string; amountUsd: string; createdAt: string }>;
  payoutHistory: Array<{
    id: string; createdAt: string; sentAt: string | null; confirmedAt: string | null;
    chain: string; asset: string; amountUsd: string; status: string; txHash: string | null; destinationAddr: string; method: string;
  }>;
};

const CHAIN_LABEL: Record<string, string> = {
  "usdt-trc20": "USDT (TRC-20)",
  "usdt-erc20": "USDT (ERC-20)",
  btc: "Bitcoin", ltc: "Litecoin", doge: "Dogecoin",
  sol: "Solana", eth: "Ether", "bnb-bsc": "BNB", tron: "Tron",
};

export default function PayoutsAdmin() {
  const [tab, setTab] = useState<"affiliates" | "work" | "payroll">("affiliates");
  return (
    <div className="flex flex-col gap-6">
      <div className="panel-quiet p-3 text-[11px] text-[var(--text-muted)] leading-relaxed">
        <strong className="text-[var(--text)]">How this works:</strong> NowPayments forwards customer crypto into your Turnkey
        hot wallets. The auto-payout runner (configured below) signs sends from those wallets on the schedule you pick —
        to affiliates (coupon commissions) and staff (salary / queued entries). Manual one-off sends are also available
        per row.
      </div>

      <TurnkeyWallets />
      <SettingsPanel />

      <div className="flex gap-1 border-b border-[var(--border)]">
        {(["affiliates", "work", "payroll"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-semibold -mb-px border-b-2 transition ${tab === t ? "border-[var(--primary)] text-[var(--text)]" : "border-transparent text-[var(--text-dim)] hover:text-[var(--text)]"}`}
          >
            {t === "affiliates" ? "Affiliates" : t === "work" ? "Work" : "Payroll"}
          </button>
        ))}
      </div>

      {tab === "affiliates" ? <AffiliatesPayouts /> : tab === "work" ? <WorkPayouts /> : <PayrollTab />}
    </div>
  );
}

function AffiliatesPayouts() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function reload() {
    setErr(null);
    try {
      const r = await fetch("/api/payouts", { cache: "no-store" });
      if (!r.ok) { setErr("Failed to load."); return; }
      const j = await r.json();
      setRows(j.affiliates ?? []);
    } catch { setErr("Network error."); }
  }
  useEffect(() => { reload(); }, []);

  if (err) return <p className="text-sm text-[#f87171]">{err}</p>;
  if (!rows) return <p className="text-sm text-[var(--text-dim)]">Loading…</p>;

  const totalOwed = rows.reduce((acc, r) => acc + Number(r.pendingUsd), 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-6">
        <div className="panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Total owed</div>
          <div className="text-2xl font-bold mt-0.5">${totalOwed.toFixed(2)}</div>
        </div>
        <div className="panel p-3">
          <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Affiliates with balance</div>
          <div className="text-2xl font-bold mt-0.5">{rows.filter((r) => Number(r.pendingUsd) > 0).length}</div>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {rows.map((row) => (
          <AffiliateCard key={row.affiliate.id} row={row} onChange={reload} />
        ))}
        {rows.length === 0 && <p className="text-sm text-[var(--text-dim)] italic">No affiliates yet.</p>}
      </div>
    </div>
  );
}

// ── Auto-payout settings ──────────────────────────────────────

type Cadence =
  | { kind: "manual" }
  | { kind: "daily" }
  | { kind: "weekly"; dayOfWeek: number }
  | { kind: "monthly"; dayOfMonth: number }
  | { kind: "interval"; everyMinutes: number };

const DAYS_OF_WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Settings = {
  autoEnabled: boolean;
  cadence: Cadence;
  minimumUsd: number;
  enabledChains: string[];
  lastRunAt: string | null;
};

const ALL_CHAINS: Array<{ value: string; label: string; supported: boolean }> = [
  { value: "usdt-trc20", label: "USDT-TRC20", supported: true },
  { value: "usdt-erc20", label: "USDT-ERC20", supported: true },
  { value: "bnb-bsc", label: "USDT-BEP20 (BSC)", supported: true },
  { value: "eth", label: "ETH (native)", supported: true },
  { value: "tron", label: "TRX (native)", supported: true },
  { value: "sol", label: "SOL", supported: true },
  { value: "btc", label: "BTC", supported: true },
  { value: "ltc", label: "LTC", supported: true },
  { value: "doge", label: "DOGE", supported: true },
];

// Vercel Hobby plan: cron heartbeat runs once per day at 00:00 UTC.
// Cadences below fire on the daily tick when the calendar matches.
const CADENCE_KINDS = [
  { value: "manual",   label: "Manual only (no auto)" },
  { value: "daily",    label: "Every day" },
  { value: "weekly",   label: "Weekly on a specific day" },
  { value: "monthly",  label: "Monthly on a specific date" },
  { value: "interval", label: "Custom: every N days since last run" },
] as const;

function SettingsPanel() {
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    fetch("/api/payouts/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setS(j.settings));
  }, []);

  if (!s) return null;

  async function save() {
    if (!s) return;
    setSaving(true); setErr(null); setOk(false);
    try {
      const r = await fetch("/api/payouts/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoEnabled: s.autoEnabled,
          cadence: s.cadence,
          minimumUsd: s.minimumUsd,
          enabledChains: s.enabledChains,
        }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Save failed."); return; }
      setOk(true);
      setS(j.settings);
    } finally { setSaving(false); }
  }

  function setKind(v: string) {
    let next: Cadence;
    switch (v) {
      case "manual":   next = { kind: "manual" }; break;
      case "daily":    next = { kind: "daily" }; break;
      case "weekly":   next = { kind: "weekly", dayOfWeek: 1 }; break;        // Monday default
      case "monthly":  next = { kind: "monthly", dayOfMonth: 1 }; break;
      case "interval": next = { kind: "interval", everyMinutes: 60 * 24 * 7 }; break;
      default: return;
    }
    setS({ ...s!, cadence: next });
  }

  function toggleChain(c: string) {
    const next = s!.enabledChains.includes(c)
      ? s!.enabledChains.filter((x) => x !== c)
      : [...s!.enabledChains, c];
    setS({ ...s!, enabledChains: next });
  }

  return (
    <section className="panel p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Auto-payout settings</h2>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={s.autoEnabled}
            onChange={(e) => setS({ ...s, autoEnabled: e.target.checked })}
          />
          <span>{s.autoEnabled ? <span className="text-emerald-400">Auto-payouts ON</span> : <span className="text-[var(--text-dim)]">Auto-payouts OFF</span>}</span>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="flex flex-col gap-1 text-xs md:col-span-2">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Cadence</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={s.cadence.kind}
              onChange={(e) => setKind(e.target.value)}
              className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] focus:outline-none focus:border-[var(--primary)]/60"
            >
              {CADENCE_KINDS.map((p) => (<option key={p.value} value={p.value}>{p.label}</option>))}
            </select>

            {s.cadence.kind === "weekly" && (
              <>
                <span className="text-[var(--text-dim)]">on</span>
                <select
                  value={s.cadence.dayOfWeek}
                  onChange={(e) => setS({ ...s, cadence: { kind: "weekly", dayOfWeek: Number(e.target.value) } })}
                  className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] focus:outline-none focus:border-[var(--primary)]/60"
                >
                  {DAYS_OF_WEEK.map((d, i) => (<option key={d} value={i}>{d}</option>))}
                </select>
              </>
            )}

            {s.cadence.kind === "monthly" && (
              <>
                <span className="text-[var(--text-dim)]">on day</span>
                <input
                  type="number" min={1} max={28}
                  value={s.cadence.dayOfMonth}
                  onChange={(e) => setS({ ...s, cadence: { kind: "monthly", dayOfMonth: Math.max(1, Math.min(28, Number(e.target.value))) } })}
                  className="w-20 px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] focus:outline-none focus:border-[var(--primary)]/60"
                />
                <span className="text-[var(--text-dim)]">of the month (1–28)</span>
              </>
            )}

            {s.cadence.kind === "interval" && (
              <>
                <span className="text-[var(--text-dim)]">every</span>
                <input
                  type="number" min={1}
                  value={Math.floor(s.cadence.everyMinutes / (60 * 24))}
                  onChange={(e) => setS({ ...s, cadence: { kind: "interval", everyMinutes: Math.max(60, Number(e.target.value) * 60 * 24) } })}
                  className="w-20 px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] focus:outline-none focus:border-[var(--primary)]/60"
                />
                <span className="text-[var(--text-dim)]">days since last run</span>
              </>
            )}
          </div>
          <span className="text-[10px] text-[var(--text-dim)]">All runs fire at 00:00 UTC — that&apos;s when the Vercel cron heartbeat ticks. Upgrade to Vercel Pro for hourly precision.</span>
        </div>

        <label className="flex flex-col gap-1 text-xs">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Minimum balance (USD)</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={s.minimumUsd}
            onChange={(e) => setS({ ...s, minimumUsd: Number(e.target.value) })}
            className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] focus:outline-none focus:border-[var(--primary)]/60"
          />
          <span className="text-[10px] text-[var(--text-dim)]">Affiliates with less owed than this are skipped each run.</span>
        </label>

        <div className="flex flex-col gap-1 text-xs">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Last run</span>
          <span className="text-sm text-[var(--text)]">{s.lastRunAt ? new Date(s.lastRunAt).toLocaleString() : <span className="text-[var(--text-dim)] italic">never</span>}</span>
        </div>
      </div>

      <div className="flex flex-col gap-1 text-xs">
        <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Enabled chains</span>
        <div className="flex flex-wrap gap-2">
          {ALL_CHAINS.map((c) => (
            <label key={c.value} className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] ${c.supported ? "border-[var(--border)] hover:border-[var(--primary)]/40 cursor-pointer" : "border-[var(--border)] opacity-50 cursor-not-allowed"}`}>
              <input
                type="checkbox"
                disabled={!c.supported}
                checked={s.enabledChains.includes(c.value)}
                onChange={() => c.supported && toggleChain(c.value)}
              />
              <span>{c.label}{!c.supported && <span className="text-[var(--text-dim)] ml-1">(soon)</span>}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={save}
          disabled={saving}
          className="btn btn-primary text-xs py-2 px-4 disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save settings"}
        </button>
        <RunNowButton />
        {err && <span className="text-[11px] text-[#f87171]">{err}</span>}
        {ok && <span className="text-[11px] text-emerald-400">Saved.</span>}
      </div>
    </section>
  );
}

function RunNowButton() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ sent: number; skipped: number; failed: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function run() {
    if (!confirm("Run auto-payouts now? Bypasses cadence; respects minimum + enabled chains.")) return;
    setBusy(true); setErr(null); setResult(null);
    try {
      const r = await fetch("/api/payouts/run", { method: "POST" });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Failed."); return; }
      const counts = (j.perAffiliate as Array<{ status: string }>).reduce(
        (acc, p) => ({ ...acc, [p.status]: (acc[p.status as "sent" | "skipped" | "failed"] ?? 0) + 1 }),
        { sent: 0, skipped: 0, failed: 0 } as { sent: number; skipped: number; failed: number },
      );
      setResult(counts);
    } finally { setBusy(false); }
  }
  return (
    <>
      <button
        onClick={run}
        disabled={busy}
        className="btn btn-secondary text-xs py-2 px-3 disabled:opacity-40"
      >
        {busy ? "Running…" : "Run now"}
      </button>
      {result && <span className="text-[11px] text-[var(--text-muted)]">{result.sent} sent, {result.skipped} skipped, {result.failed} failed.</span>}
      {err && <span className="text-[11px] text-[#f87171]">{err}</span>}
    </>
  );
}

function AffiliateCard({ row, onChange }: { row: Row; onChange: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [paying, setPaying] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const owe = Number(row.pendingUsd);
  const a = row.affiliate;
  const hasPayout = !!a.payoutChain && !!a.payoutAddr;

  async function pay() {
    if (!hasPayout) { setErr("Affiliate hasn't set chain/address yet."); return; }
    if (!txHash.trim()) { setErr("Paste the tx hash from your send."); return; }
    setPaying(true); setErr(null);
    try {
      const r = await fetch("/api/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          affiliateId: a.id,
          redemptionIds: row.pendingRedemptions.map((r) => r.id),
          method: "manual",
          txHash: txHash.trim(),
        }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Payout failed."); return; }
      setTxHash("");
      setExpanded(false);
      onChange();
    } finally { setPaying(false); }
  }

  return (
    <div className={`panel ${owe > 0 ? "border-[var(--primary)]/30" : ""}`}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-3 p-4 hover:bg-[var(--bg-2)]/40 transition"
      >
        <div className="flex items-center gap-4">
          <span className="text-[var(--text-dim)] text-xs">{expanded ? "▼" : "▶"}</span>
          <div className="text-left">
            <div className="font-semibold">{a.name}</div>
            <div className="text-[11px] text-[var(--text-dim)]">
              {a.payoutChain ? CHAIN_LABEL[a.payoutChain] ?? a.payoutChain : <span className="italic">no payout setup</span>}
              {a.payoutAddr && <span className="font-mono ml-2 text-[10px]">{a.payoutAddr.slice(0, 8)}…{a.payoutAddr.slice(-6)}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className={`text-lg font-bold ${owe > 0 ? "text-[var(--primary)]" : "text-[var(--text-dim)]"}`}>${row.pendingUsd}</div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{row.pendingCount} redemption{row.pendingCount === 1 ? "" : "s"}</div>
          </div>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-[var(--border)] p-4 flex flex-col gap-4">
          {owe > 0 && (
            <div className="flex flex-col gap-3">
              {!hasPayout ? (
                <p className="text-[12px] text-[#fbbf24]">
                  This affiliate hasn&apos;t set a chain and address yet — they need to do that in the affiliate panel before you can pay.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Send <strong>${row.pendingUsd}</strong> of <strong>{CHAIN_LABEL[a.payoutChain!] ?? a.payoutChain}</strong> to{" "}
                    <span className="font-mono text-[11px] break-all">{a.payoutAddr}</span>, then paste the tx hash below.
                  </p>
                  <div className="flex items-stretch gap-2">
                    <input
                      type="text"
                      value={txHash}
                      onChange={(e) => setTxHash(e.target.value)}
                      placeholder="tx hash"
                      className="flex-1 px-3 py-2 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs font-mono focus:outline-none focus:border-[var(--primary)]/60"
                    />
                    <button
                      type="button"
                      onClick={pay}
                      disabled={paying || !txHash.trim()}
                      className="btn btn-primary text-xs px-4 disabled:opacity-40"
                    >
                      {paying ? "Recording…" : `Record payment of $${row.pendingUsd}`}
                    </button>
                  </div>
                  {err && <p className="text-[11px] text-[#f87171]">{err}</p>}
                </div>
              )}

              <div>
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold mb-1">Including {row.pendingCount} redemption{row.pendingCount === 1 ? "" : "s"}</p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-1 text-[11px]">
                  {row.pendingRedemptions.map((r) => (
                    <div key={r.id} className="flex justify-between gap-2 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)]">
                      <span className="text-[var(--text-dim)] font-mono">{new Date(r.createdAt).toLocaleDateString()}</span>
                      <span className="font-mono">${r.amountUsd}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {row.payoutHistory.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold flex items-center gap-1 hover:text-[var(--text)]"
              >
                <span>{showHistory ? "▼" : "▶"}</span>
                Payout history ({row.payoutHistory.length})
              </button>
              {showHistory && (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead className="text-[var(--text-dim)]">
                      <tr>
                        <th className="text-left py-1">Date</th>
                        <th className="text-left py-1">Chain</th>
                        <th className="text-right py-1">$</th>
                        <th className="text-left py-1">Status</th>
                        <th className="text-left py-1">Tx</th>
                      </tr>
                    </thead>
                    <tbody>
                      {row.payoutHistory.map((p) => (
                        <tr key={p.id} className="border-t border-[var(--border)]">
                          <td className="py-1 text-[var(--text-dim)] whitespace-nowrap">{new Date(p.createdAt).toLocaleDateString()}</td>
                          <td className="py-1">{p.asset} <span className="text-[var(--text-dim)]">({CHAIN_LABEL[p.chain] ?? p.chain})</span></td>
                          <td className="py-1 text-right">${p.amountUsd}</td>
                          <td className="py-1">{p.status}</td>
                          <td className="py-1 font-mono text-[10px] truncate max-w-[180px]" title={p.txHash ?? ""}>{p.txHash ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
