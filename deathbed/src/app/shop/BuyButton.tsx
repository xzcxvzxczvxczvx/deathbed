"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useTestMode } from "../TestModeContext";

const COINS: { code: string; name: string; symbol: string; network: string; color: string; icon: string }[] = [
  { code: "btc",       name: "Bitcoin",   symbol: "BTC",  network: "Bitcoin",      color: "#f7931a", icon: "https://cdn.simpleicons.org/bitcoin/f7931a" },
  { code: "eth",       name: "Ethereum",  symbol: "ETH",  network: "Ethereum",     color: "#627eea", icon: "https://cdn.simpleicons.org/ethereum/627eea" },
  { code: "usdttrc20", name: "Tether",    symbol: "USDT", network: "Tron (TRC20)", color: "#26a17b", icon: "https://cdn.simpleicons.org/tether/26a17b" },
  { code: "usdterc20", name: "Tether",    symbol: "USDT", network: "Ethereum (ERC20)", color: "#26a17b", icon: "https://cdn.simpleicons.org/tether/26a17b" },
  { code: "ltc",       name: "Litecoin",  symbol: "LTC",  network: "Litecoin",     color: "#a6a9aa", icon: "https://cdn.simpleicons.org/litecoin/a6a9aa" },
  { code: "sol",       name: "Solana",    symbol: "SOL",  network: "Solana",       color: "#9945ff", icon: "https://cdn.simpleicons.org/solana/9945ff" },
  { code: "doge",      name: "Dogecoin",  symbol: "DOGE", network: "Dogecoin",     color: "#c2a633", icon: "https://cdn.simpleicons.org/dogecoin/c2a633" },
  { code: "bnbbsc",    name: "BNB",       symbol: "BNB",  network: "BNB Smart Chain", color: "#f3ba2f", icon: "https://cdn.simpleicons.org/bnbchain/f3ba2f" },
];

type Step = "form" | "creating" | "pay" | "checking" | "done" | "failed";

type Payment = {
  orderId: string;
  payAddress: string;
  payAmount: number;
  payCurrency: string;
};

type BoostParams = {
  game: "valorant" | "rivals";
  from: string;
  to: string;
  mode?: string;
  addons?: string[];
};

export default function BuyButton({
  productId,
  boost,
  requiresInvite,
  quantity,
  couponCode,
  onActiveChange,
}: {
  productId: string;
  boost?: BoostParams;
  requiresInvite?: boolean;
  quantity?: number;
  // Coupon code, owned by the parent modal so its UI can sit above the
  // Buy form. We pass it through to the checkout request and re-validate
  // server-side.
  couponCode?: string | null;
  // Fires whenever the button leaves/returns to its initial form step, so
  // the parent modal can hide sibling UI (like Add to Cart) while a
  // payment is being generated or displayed.
  onActiveChange?: (active: boolean) => void;
}) {
  const { enabled: testMode } = useTestMode();
  const qty = Math.max(1, Math.min(99, Math.floor(quantity ?? 1)));
  const effectiveQuantity = qty > 1 ? qty : undefined;
  const requiresUsername = !!boost;
  // Discord username for the duo partner — any game in duo mode.
  const requiresDiscord = !!boost && boost.mode === "duo";

  const [step, setStep] = useState<Step>("form");
  // Per-unit arrays so qty=3 yields 3 invite slots / 3 username slots / etc.
  const [serverInvites, setServerInvites] = useState<string[]>([""]);
  const [gameUsernames, setGameUsernames] = useState<string[]>([""]);
  const [discordUsernames, setDiscordUsernames] = useState<string[]>([""]);
  const [coin, setCoin] = useState("btc");
  const [tosAccepted, setTosAccepted] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  // Resize per-unit arrays to match qty (preserve existing entries).
  useEffect(() => {
    const resize = (prev: string[]) => {
      if (prev.length === qty) return prev;
      const next = prev.slice(0, qty);
      while (next.length < qty) next.push("");
      return next;
    };
    setServerInvites((p) => resize(p));
    setGameUsernames((p) => resize(p));
    setDiscordUsernames((p) => resize(p));
  }, [qty]);

  const inviteRegex = /^(https?:\/\/)?(www\.)?(discord\.gg|discord\.com\/invite|dsc\.gg)\/[A-Za-z0-9\-]+/i;
  const invitesValid = !requiresInvite || serverInvites.slice(0, qty).every((v) => inviteRegex.test(v.trim()));
  const usernamesValid = !requiresUsername || gameUsernames.slice(0, qty).every((v) => v.trim().length >= 3);
  const discordsValid = !requiresDiscord || discordUsernames.slice(0, qty).every((v) => v.trim().length >= 2);
  const usernamePlaceholder = boost?.game === "rivals" ? "Marvel Rivals username (e.g. Spider-Man#NA1)" : "Riot ID (e.g. Player#NA1)";
  const usernameLabel = boost?.game === "rivals" ? "Marvel Rivals username" : "Riot ID";

  // Generate QR when payment is ready
  useEffect(() => {
    if (!payment) return;
    QRCode.toDataURL(payment.payAddress, { width: 240, margin: 1 }).then(setQrUrl).catch(() => {});
  }, [payment]);

  // Tell the parent whether we're past the form (so it can hide Add to Cart
  // once the payment QR is rendered).
  useEffect(() => {
    onActiveChange?.(step !== "form");
  }, [step, onActiveChange]);

  // Poll order status every 10s while on pay screen
  useEffect(() => {
    if (step !== "pay" || !payment) return;
    const interval = setInterval(async () => {
      try {
        const r = await fetch(`/api/order/${payment.orderId}/status`, { cache: "no-store" });
        const j = await r.json();
        if (j.status === "paid" || j.status === "delivered") {
          clearInterval(interval);
          setStep("done");
        } else if (j.status === "failed") {
          clearInterval(interval);
          setStep("failed");
        }
      } catch {}
    }, 10000);
    return () => clearInterval(interval);
  }, [step, payment]);

  async function startCheckout() {
    setErr(null);
    if (requiresInvite && !invitesValid) {
      setErr(qty > 1
        ? `Enter a valid Discord server invite for each of the ${qty} units.`
        : "Enter a valid Discord server invite link (e.g. discord.gg/your-server).");
      return;
    }
    if (requiresUsername && !usernamesValid) {
      setErr(qty > 1
        ? `Enter the ${usernameLabel} for each of the ${qty} accounts.`
        : `Enter your ${usernameLabel} so we can boost the right account.`);
      return;
    }
    if (requiresDiscord && !discordsValid) {
      setErr(qty > 1
        ? `Enter a Discord username (for the duo partner) for each of the ${qty} units.`
        : "Enter your Discord username so the booster can party up.");
      return;
    }
    if (!tosAccepted) {
      setErr("You must accept the Terms of Service before paying.");
      return;
    }
    setStep("creating");

    const trimmedInvites = serverInvites.slice(0, qty).map((s) => s.trim());
    const trimmedUsernames = gameUsernames.slice(0, qty).map((s) => s.trim());
    const trimmedDiscords = discordUsernames.slice(0, qty).map((s) => s.trim());

    async function attempt(): Promise<any> {
      const r = await fetch("/api/checkout/crypto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          payCurrency: coin,
          ...(testMode ? { testMode: true } : {}),
          ...(boost ? { boost } : {}),
          // Single-unit case keeps the legacy single-field names so the
          // server's old code path stays simple. Multi-unit sends arrays.
          ...(requiresInvite && qty === 1 ? { serverInvite: trimmedInvites[0] } : {}),
          ...(requiresInvite && qty > 1 ? { serverInvites: trimmedInvites } : {}),
          ...(requiresUsername && qty === 1 ? { gameUsername: trimmedUsernames[0] } : {}),
          ...(requiresUsername && qty > 1 ? { gameUsernames: trimmedUsernames } : {}),
          ...(requiresDiscord && qty === 1 ? { discordUsername: trimmedDiscords[0] } : {}),
          ...(requiresDiscord && qty > 1 ? { discordUsernames: trimmedDiscords } : {}),
          ...(effectiveQuantity && effectiveQuantity > 1 ? { quantity: effectiveQuantity } : {}),
          ...(couponCode ? { couponCode } : {}),
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        const e: any = new Error(data.error || `Server returned ${r.status}`);
        e.status = r.status;
        throw e;
      }
      return data;
    }

    try {
      let data;
      try {
        data = await attempt();
      } catch (e: any) {
        // Retry once on 5xx (cold start, transient DB issues)
        if (e?.status && e.status >= 500) {
          await new Promise((r) => setTimeout(r, 1200));
          data = await attempt();
        } else {
          throw e;
        }
      }
      setPayment(data);
      setStep("pay");
    } catch (e: any) {
      setErr(e.message || "Something went wrong — please try again.");
      setStep("form");
    }
  }

  if (step === "form" || step === "creating") {
    return (
      <div className="flex flex-col gap-3 mt-2">
        {requiresInvite && (
          <div className="flex flex-col gap-2">
            <label className="text-[0.7rem] uppercase tracking-wider font-bold text-[var(--text-muted)]">
              Discord server invite{qty > 1 ? "s" : ""} <span className="text-[#f87171]">*</span>
            </label>
            {Array.from({ length: qty }).map((_, i) => (
              <input
                key={i}
                type="text"
                placeholder={qty > 1 ? `Server #${i + 1} invite (https://discord.gg/...)` : "https://discord.gg/your-server"}
                value={serverInvites[i] ?? ""}
                onChange={(e) => setServerInvites((prev) => {
                  const next = [...prev];
                  while (next.length <= i) next.push("");
                  next[i] = e.target.value;
                  return next;
                })}
                disabled={step === "creating"}
                className="px-4 py-3 rounded-lg bg-[var(--bg-3)] border border-[var(--border-2)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--primary)]"
              />
            ))}
            <p className="text-[0.65rem] text-[var(--text-dim)]">
              {qty > 1
                ? `Required — one invite per unit (${qty} total) so each server gets its boost.`
                : "Required — we need a working invite to deliver the boosts to your server."}
            </p>
          </div>
        )}
        {requiresUsername && (
          <div className="flex flex-col gap-2">
            <label className="text-[0.7rem] uppercase tracking-wider font-bold text-[var(--text-muted)]">
              {usernameLabel}{qty > 1 ? "s" : ""} <span className="text-[#f87171]">*</span>
            </label>
            {Array.from({ length: qty }).map((_, i) => (
              <input
                key={i}
                type="text"
                placeholder={qty > 1 ? `Account #${i + 1} — ${usernamePlaceholder}` : usernamePlaceholder}
                value={gameUsernames[i] ?? ""}
                onChange={(e) => setGameUsernames((prev) => {
                  const next = [...prev];
                  while (next.length <= i) next.push("");
                  next[i] = e.target.value;
                  return next;
                })}
                disabled={step === "creating"}
                className="px-4 py-3 rounded-lg bg-[var(--bg-3)] border border-[var(--border-2)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--primary)]"
              />
            ))}
            <p className="text-[0.65rem] text-[var(--text-dim)]">
              {qty > 1
                ? `Required — one per account (${qty} total).`
                : "Required — so we can boost the right account."}
            </p>
          </div>
        )}
        {requiresDiscord && (
          <div className="flex flex-col gap-2">
            <label className="text-[0.7rem] uppercase tracking-wider font-bold text-[var(--text-muted)]">
              Discord username{qty > 1 ? "s" : ""} (duo partner) <span className="text-[#f87171]">*</span>
            </label>
            {Array.from({ length: qty }).map((_, i) => (
              <input
                key={i}
                type="text"
                placeholder={qty > 1 ? `Account #${i + 1} — your Discord (e.g. yourname)` : "Your Discord (e.g. yourname)"}
                value={discordUsernames[i] ?? ""}
                onChange={(e) => setDiscordUsernames((prev) => {
                  const next = [...prev];
                  while (next.length <= i) next.push("");
                  next[i] = e.target.value;
                  return next;
                })}
                disabled={step === "creating"}
                className="px-4 py-3 rounded-lg bg-[var(--bg-3)] border border-[var(--border-2)] text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--primary)]"
              />
            ))}
            <p className="text-[0.65rem] text-[var(--text-dim)]">
              Required — the booster will DM you to party up.
            </p>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <label className="text-[0.7rem] uppercase tracking-wider font-bold text-[var(--text-muted)]">
            Payment method
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {COINS.map((c) => {
              const active = coin === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setCoin(c.code)}
                  disabled={step === "creating"}
                  aria-pressed={active}
                  className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl border transition-all ${
                    active
                      ? "bg-gradient-to-br from-[rgb(46_119_176/0.25)] to-[rgb(152_200_237/0.10)] border-[rgb(152_200_237/0.50)]"
                      : "bg-white/[0.03] border-[var(--border)] hover:border-[rgb(152_200_237/0.30)] hover:bg-white/[0.06]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={c.icon}
                    alt={c.symbol}
                    className="w-7 h-7 object-contain"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                  />
                  <div className="text-[0.7rem] font-bold leading-tight">{c.symbol}</div>
                  <div className="text-[0.55rem] uppercase tracking-wider text-[var(--text-muted)] leading-tight">
                    {c.network}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        <label className="flex items-start gap-2 text-xs text-[var(--text-muted)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={tosAccepted}
            onChange={(e) => setTosAccepted(e.target.checked)}
            disabled={step === "creating"}
            className="mt-0.5 w-4 h-4 accent-[var(--primary)] cursor-pointer"
          />
          <span>
            I have read and understood deathbed's{" "}
            <a
              href="https://deathbed.cc/terms-of-service"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "#60a5fa", textDecoration: "underline" }} className="hover:opacity-80"
              onClick={(e) => e.stopPropagation()}
            >
              Terms of Service
            </a>
            .
          </span>
        </label>
        <button onClick={startCheckout} disabled={step === "creating" || !tosAccepted} className="btn btn-primary disabled:opacity-50 disabled:cursor-not-allowed text-base py-3">
          {step === "creating" ? "Creating invoice..." : "Generate Payment Address"}
        </button>
        {err && <p className="text-sm text-[#f87171]">{err}</p>}
        <p className="text-xs text-[var(--text-dim)]">
          Your deliverable will appear on the order page once payment confirms. By paying you agree to our{" "}
          <a
            href="https://deathbed.cc/terms-of-service"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "#60a5fa", textDecoration: "underline" }} className="hover:opacity-80"
          >
            Terms of Service
          </a>
          .
        </p>
      </div>
    );
  }

  if (step === "pay" && payment) {
    return (
      <div className="flex flex-col gap-4 mt-2 p-5 rounded-2xl bg-[var(--bg-3)] border border-[var(--primary)]/40">
        <button
          type="button"
          onClick={() => {
            setPayment(null);
            setQrUrl(null);
            setStep("form");
          }}
          className="self-start inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--primary)]"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          Back
        </button>
        {qrUrl && <img src={qrUrl} alt="payment QR" className="self-center rounded-lg bg-white p-2" />}
        <CopyField label={`Payment amount (${payment.payCurrency.toUpperCase()})`} value={String(payment.payAmount)} />
        <CopyField label="Wallet address" value={payment.payAddress} />
        <a
          href={`/shop/${payment.orderId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary text-sm py-2.5 text-center"
        >
          I have sent the payment →
        </a>
        <div className="text-xs text-[var(--text-muted)] flex flex-col gap-1 mt-1">
          <p>🔄 Status updates live once you hit the button above.</p>
          <p>
            By paying you agree to our{" "}
            <a
              href="https://deathbed.cc/terms-of-service"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "#60a5fa", textDecoration: "underline" }} className="hover:opacity-80"
            >
              Terms of Service
            </a>
            .
          </p>
        </div>
      </div>
    );
  }

  if (step === "done") {
    return (
      <div className="mt-2 p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/40">
        <p className="font-bold text-emerald-400">✓ Payment confirmed!</p>
        <p className="text-sm text-[var(--text-muted)] mt-2">Your deliverable will appear on the order page shortly:</p>
        <a href={`/order/${payment?.orderId}`} className="inline-block mt-3 btn btn-primary text-sm">View order</a>
      </div>
    );
  }

  return (
    <div className="mt-2 p-5 rounded-2xl bg-red-500/10 border border-red-500/40">
      <p className="font-bold text-red-400">Payment failed or expired.</p>
      <button onClick={() => { setStep("form"); setPayment(null); }} className="mt-3 btn btn-secondary text-sm">Try again</button>
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs uppercase tracking-wider font-bold text-[var(--text-dim)]">{label}</p>
      <div className="flex gap-2 items-center">
        <code className="flex-1 px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs break-all">{value}</code>
        <button
          onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="px-3 py-2 rounded-lg bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-[var(--primary)] text-xs font-semibold hover:bg-[var(--primary)]/20"
        >
          {copied ? "✓" : "Copy"}
        </button>
      </div>
    </div>
  );
}
