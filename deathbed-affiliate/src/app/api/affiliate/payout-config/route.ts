import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { affiliates } from "@/db/schema";
import { getCurrentAffiliate } from "@/db/current-affiliate";

export const runtime = "nodejs";

export const PAYOUT_CHAINS = [
  "usdt-trc20",
  "usdt-erc20",
  "btc",
  "ltc",
  "doge",
  "sol",
  "eth",
  "bnb-bsc",
  "tron",
] as const;

// Minimal sanity-check per chain. We don't fully validate — the admin
// will see the address on the payout screen and Turnkey/manual flow
// rejects malformed inputs at send time.
function looksValid(chain: string, addr: string): boolean {
  const a = addr.trim();
  if (a.length < 10) return false;
  switch (chain) {
    case "btc": return /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{20,90}$/.test(a);
    case "ltc": return /^(ltc1|[LM3])[a-zA-HJ-NP-Z0-9]{20,90}$/.test(a);
    case "doge": return /^D[a-km-zA-HJ-NP-Z1-9]{25,40}$/.test(a);
    case "sol": return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
    case "eth":
    case "bnb-bsc":
    case "usdt-erc20": return /^0x[a-fA-F0-9]{40}$/.test(a);
    case "tron":
    case "usdt-trc20": return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a);
    default: return true;
  }
}

export async function POST(req: Request) {
  const me = await getCurrentAffiliate();
  if (!me) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  let body: { payoutChain?: string; payoutAddr?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const chain = String(body.payoutChain ?? "").trim();
  const addr = String(body.payoutAddr ?? "").trim();
  if (!PAYOUT_CHAINS.includes(chain as (typeof PAYOUT_CHAINS)[number])) {
    return NextResponse.json({ error: "Unknown chain." }, { status: 400 });
  }
  if (!looksValid(chain, addr)) {
    return NextResponse.json({ error: "Address doesn't look right for that chain." }, { status: 400 });
  }

  await db.update(affiliates).set({ payoutChain: chain, payoutAddr: addr }).where(eq(affiliates.id, me.affiliateId));
  return NextResponse.json({ ok: true });
}
