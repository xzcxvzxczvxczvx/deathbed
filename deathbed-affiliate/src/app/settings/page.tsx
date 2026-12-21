"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const CHAINS: Array<{ value: string; label: string; recommended?: boolean }> = [
  { value: "usdt-trc20", label: "USDT (TRC-20) — low fees", recommended: true },
  { value: "usdt-erc20", label: "USDT (ERC-20) — Ethereum" },
  { value: "btc", label: "Bitcoin (BTC)" },
  { value: "ltc", label: "Litecoin (LTC)" },
  { value: "doge", label: "Dogecoin (DOGE)" },
  { value: "sol", label: "Solana (SOL)" },
  { value: "eth", label: "Ether (ETH)" },
  { value: "bnb-bsc", label: "BNB Smart Chain" },
  { value: "tron", label: "TRX (Tron)" },
];

export default function Settings() {
  const [chain, setChain] = useState<string>("usdt-trc20");
  const [addr, setAddr] = useState<string>("");
  const [savedChain, setSavedChain] = useState<string | null>(null);
  const [savedAddr, setSavedAddr] = useState<string | null>(null);
  const [name, setName] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/affiliate/me", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setName(j.affiliate.name);
      if (j.affiliate.payoutChain) { setChain(j.affiliate.payoutChain); setSavedChain(j.affiliate.payoutChain); }
      if (j.affiliate.payoutAddr) { setAddr(j.affiliate.payoutAddr); setSavedAddr(j.affiliate.payoutAddr); }
    })();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null); setOk(false);
    try {
      const r = await fetch("/api/affiliate/payout-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payoutChain: chain, payoutAddr: addr.trim() }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Could not save."); return; }
      setSavedChain(chain); setSavedAddr(addr.trim()); setOk(true);
    } finally { setBusy(false); }
  }

  const dirty = chain !== savedChain || addr.trim() !== (savedAddr ?? "");

  return (
    <div className="max-w-2xl mx-auto p-6 flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-sm text-zinc-500">{name}</p>
        </div>
        <Link href="/" className="px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-sm hover:bg-zinc-800">Back</Link>
      </header>

      <form onSubmit={save} className="flex flex-col gap-4 p-6 rounded-lg border border-zinc-800 bg-zinc-900">
        <h2 className="text-lg font-semibold">Payout destination</h2>
        <p className="text-sm text-zinc-500">Pick the chain and paste the address you control. Double-check it — payouts can&apos;t be reversed.</p>

        <label className="flex flex-col gap-1">
          <span className="text-xs uppercase tracking-wider text-zinc-400">Chain</span>
          <select
            value={chain}
            onChange={(e) => setChain(e.target.value)}
            className="px-3 py-2 rounded-md bg-zinc-950 border border-zinc-800"
          >
            {CHAINS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}{c.recommended ? " ✓ recommended" : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs uppercase tracking-wider text-zinc-400">Address</span>
          <input
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            placeholder="paste your wallet address"
            spellCheck={false}
            className="px-3 py-2 rounded-md bg-zinc-950 border border-zinc-800 font-mono text-sm"
          />
        </label>

        {err && <p className="text-sm text-red-400">{err}</p>}
        {ok && <p className="text-sm text-emerald-400">Saved.</p>}

        <button
          type="submit"
          disabled={busy || !dirty || addr.trim().length < 10}
          className="self-start px-4 py-2 rounded-md bg-zinc-100 text-zinc-900 font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </form>
    </div>
  );
}
