"use client";

import { useEffect, useState } from "react";

type Account = { address: string; addressFormat: string; path: string };
type Wallet = { walletId: string; walletName: string; createdAt: string; accounts: Account[] };

const FORMAT_LABEL: Record<string, string> = {
  ADDRESS_FORMAT_ETHEREUM: "EVM (ETH / BNB / USDT-ERC20)",
  ADDRESS_FORMAT_TRON: "Tron (TRX / USDT-TRC20)",
  ADDRESS_FORMAT_SOLANA: "Solana (SOL)",
  ADDRESS_FORMAT_BITCOIN_MAINNET_P2WPKH: "Bitcoin (BTC, segwit)",
  ADDRESS_FORMAT_COMPRESSED: "Pubkey (LTC / DOGE — address derived at send time)",
};

export default function TurnkeyWallets() {
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function reload() {
    setErr(null);
    try {
      const r = await fetch("/api/turnkey/wallets", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) {
        setErr(j.error ?? "Failed to load.");
        setWallets([]);
        return;
      }
      setWallets(j.wallets ?? []);
    } catch { setErr("Network error."); }
  }
  useEffect(() => { reload(); }, []);

  async function createOrSync() {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await fetch("/api/turnkey/wallets", { method: "POST" });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Failed."); return; }
      setMsg(j.created ? "Hot wallet created." : (j.addedAccounts ? `Synced — added ${j.addedAccounts} missing account(s).` : "Already up to date."));
      reload();
    } finally { setBusy(false); }
  }

  function copy(addr: string) {
    navigator.clipboard.writeText(addr);
    setCopied(addr);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <section className="panel p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Turnkey hot wallets</h2>
        <button
          onClick={createOrSync}
          disabled={busy}
          className="btn btn-primary text-xs py-2 px-3 disabled:opacity-40"
        >
          {busy ? "…" : (wallets && wallets.length > 0 ? "Sync accounts" : "Create hot wallet")}
        </button>
      </div>

      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
        These are the addresses NowPayments forwards customer crypto into. Set them as your NowPayments payout addresses
        (one per chain). Turnkey holds the private keys; the auto-payout runner asks Turnkey to sign send transactions
        from these addresses to your affiliates.
      </p>

      {err && <p className="text-[11px] text-[#f87171]">{err}</p>}
      {msg && <p className="text-[11px] text-emerald-400">{msg}</p>}

      {!wallets && <p className="text-xs text-[var(--text-dim)]">Loading…</p>}
      {wallets && wallets.length === 0 && !err && (
        <p className="text-xs text-[var(--text-dim)] italic">No Turnkey wallets yet. Click &quot;Create hot wallet&quot; above.</p>
      )}

      {wallets && wallets.length > 0 && (
        <div className="flex flex-col gap-3">
          {wallets.map((w) => (
            <div key={w.walletId} className="border border-[var(--border)] rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-[var(--bg-2)] text-xs flex items-center justify-between">
                <span className="font-semibold">{w.walletName}</span>
                <span className="text-[10px] text-[var(--text-dim)] font-mono">{w.walletId.slice(0, 8)}…</span>
              </div>
              <table className="w-full text-xs">
                <thead className="text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
                  <tr>
                    <th className="text-left px-3 py-1.5">Chain family</th>
                    <th className="text-left px-3 py-1.5">Address</th>
                    <th className="text-right px-3 py-1.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {w.accounts.map((a) => (
                    <tr key={a.address} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2">{FORMAT_LABEL[a.addressFormat] ?? a.addressFormat}</td>
                      <td className="px-3 py-2 font-mono text-[11px] break-all">{a.address}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => copy(a.address)}
                          className="text-xs font-semibold px-2 py-1 rounded-md border border-[var(--border)] hover:border-[var(--primary)]/40"
                        >
                          {copied === a.address ? "Copied" : "Copy"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
