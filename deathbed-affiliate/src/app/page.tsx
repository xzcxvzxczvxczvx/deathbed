"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Me = {
  affiliate: { id: string; name: string; email: string | null; payoutAddr: string | null; payoutChain: string | null; commissionPct: string | null };
  coupons: Array<{ id: string; code: string; active: boolean; redeemedCount: number; maxRedemptions: number | null; commissionPctOverride: string | null }>;
  earnings: { lifetimeUsd: string; paidUsd: string; pendingUsd: string };
  payouts: Array<{ id: string; createdAt: string; sentAt: string | null; confirmedAt: string | null; chain: string; asset: string; amountUsd: string; status: string; txHash: string | null; destinationAddr: string }>;
  recentRedemptions: Array<{ id: string; createdAt: string; confirmed: boolean; commissionAmount: string | null; discountApplied: string; paid: boolean }>;
};

export default function Dashboard() {
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/affiliate/me", { cache: "no-store" });
        if (!r.ok) { setErr("Could not load profile."); return; }
        setMe(await r.json());
      } catch { setErr("Network error."); }
    })();
  }, []);

  async function logout() {
    await fetch("/api/staff/logout", { method: "POST" });
    window.location.reload();
  }

  if (err) return <div className="p-8 text-red-400">{err}</div>;
  if (!me) return <div className="p-8 text-zinc-500">Loading…</div>;

  return (
    <div className="max-w-5xl mx-auto p-6 flex flex-col gap-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{me.affiliate.name}</h1>
          <p className="text-sm text-zinc-500">Affiliate dashboard</p>
        </div>
        <div className="flex gap-2">
          <Link href="/settings" className="px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-sm hover:bg-zinc-800">Settings</Link>
          <button onClick={logout} className="px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-sm hover:bg-zinc-800">Sign out</button>
        </div>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Pending payout" value={`$${me.earnings.pendingUsd}`} accent />
        <StatCard label="Lifetime earned" value={`$${me.earnings.lifetimeUsd}`} />
        <StatCard label="Paid out" value={`$${me.earnings.paidUsd}`} />
      </section>

      {!me.affiliate.payoutAddr && (
        <div className="p-4 rounded-lg bg-amber-950/40 border border-amber-900 text-amber-200 text-sm">
          You haven&apos;t set a payout address yet.{" "}
          <Link href="/settings" className="underline">Add one in settings</Link> so we can pay your earnings.
        </div>
      )}

      <section>
        <h2 className="text-sm uppercase tracking-wider text-zinc-500 mb-3">Your codes</h2>
        <div className="rounded-lg border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-zinc-400">
              <tr><th className="text-left p-3">Code</th><th className="text-left p-3">Status</th><th className="text-right p-3">Used</th><th className="text-right p-3">Commission</th></tr>
            </thead>
            <tbody>
              {me.coupons.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-zinc-500">No coupons assigned yet.</td></tr>}
              {me.coupons.map((c) => (
                <tr key={c.id} className="border-t border-zinc-800">
                  <td className="p-3 font-mono">{c.code}</td>
                  <td className="p-3">{c.active ? <span className="text-emerald-400">active</span> : <span className="text-zinc-500">paused</span>}</td>
                  <td className="p-3 text-right">{c.redeemedCount}{c.maxRedemptions ? ` / ${c.maxRedemptions}` : ""}</td>
                  <td className="p-3 text-right">{c.commissionPctOverride ? `${c.commissionPctOverride}%` : (me.affiliate.commissionPct ? `${me.affiliate.commissionPct}%` : "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-sm uppercase tracking-wider text-zinc-500 mb-3">Recent activity</h2>
        <div className="rounded-lg border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-zinc-400">
              <tr><th className="text-left p-3">Date</th><th className="text-left p-3">Discount used</th><th className="text-left p-3">Status</th><th className="text-right p-3">Your cut</th><th className="text-right p-3">Paid?</th></tr>
            </thead>
            <tbody>
              {me.recentRedemptions.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-zinc-500">No redemptions yet.</td></tr>}
              {me.recentRedemptions.map((r) => (
                <tr key={r.id} className="border-t border-zinc-800">
                  <td className="p-3 text-zinc-400">{new Date(r.createdAt).toLocaleDateString()}</td>
                  <td className="p-3">${r.discountApplied}</td>
                  <td className="p-3">{r.confirmed ? <span className="text-emerald-400">confirmed</span> : <span className="text-zinc-500">pending</span>}</td>
                  <td className="p-3 text-right">{r.commissionAmount ? `$${r.commissionAmount}` : "—"}</td>
                  <td className="p-3 text-right">{r.paid ? <span className="text-emerald-400">paid</span> : <span className="text-zinc-500">pending</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-sm uppercase tracking-wider text-zinc-500 mb-3">Payouts</h2>
        <div className="rounded-lg border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-zinc-400">
              <tr><th className="text-left p-3">Date</th><th className="text-left p-3">Chain</th><th className="text-right p-3">Amount</th><th className="text-left p-3">Status</th><th className="text-left p-3">Tx</th></tr>
            </thead>
            <tbody>
              {me.payouts.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-zinc-500">No payouts yet.</td></tr>}
              {me.payouts.map((p) => (
                <tr key={p.id} className="border-t border-zinc-800">
                  <td className="p-3 text-zinc-400">{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td className="p-3">{p.asset} <span className="text-zinc-500">({p.chain})</span></td>
                  <td className="p-3 text-right">${p.amountUsd}</td>
                  <td className="p-3">{p.status}</td>
                  <td className="p-3 font-mono text-xs truncate max-w-[180px]" title={p.txHash ?? ""}>{p.txHash ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`p-4 rounded-lg border ${accent ? "border-emerald-900 bg-emerald-950/30" : "border-zinc-800 bg-zinc-900"}`}>
      <div className="text-xs uppercase tracking-wider text-zinc-500">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${accent ? "text-emerald-300" : ""}`}>{value}</div>
    </div>
  );
}
