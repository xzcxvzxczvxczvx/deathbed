import { NextResponse } from "next/server";
import { desc, eq, inArray, isNull, and, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { affiliates, couponRedemptions, payouts, payoutLines } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// Chain → canonical asset ticker. Drives the asset field on the payout row.
const CHAIN_ASSET: Record<string, string> = {
  "usdt-trc20": "USDT",
  "usdt-erc20": "USDT",
  btc: "BTC",
  ltc: "LTC",
  doge: "DOGE",
  sol: "SOL",
  eth: "ETH",
  "bnb-bsc": "BNB",
  tron: "TRX",
};

// GET /api/payouts — operator view. For every affiliate, returns:
//   - their on-file payout chain + address
//   - the list of confirmed redemptions not yet attached to a payout
//   - the dollar total of those (= what we owe them right now)
//   - their recent payout history
// Anyone with no unpaid redemptions still shows so the admin can see them.
export async function GET() {
  const allAffiliates = await db.select().from(affiliates).orderBy(desc(affiliates.createdAt));
  if (allAffiliates.length === 0) {
    return NextResponse.json({ affiliates: [] });
  }

  // All confirmed redemptions, grouped by affiliate.
  const confirmed = await db
    .select()
    .from(couponRedemptions)
    .where(and(eq(couponRedemptions.confirmed, true), sql`${couponRedemptions.affiliateId} IS NOT NULL`));

  // Which redemptions are already covered by a payout line that isn't 'failed'.
  const allLines = await db.select().from(payoutLines);
  const allPayouts = await db.select().from(payouts);
  const livePayoutIds = new Set(allPayouts.filter((p) => p.status !== "failed").map((p) => p.id));
  const paidRedemptionIds = new Set(allLines.filter((l) => livePayoutIds.has(l.payoutId)).map((l) => l.redemptionId));

  // Bucket data per affiliate.
  type Bucket = {
    affiliate: typeof affiliates.$inferSelect;
    pendingRedemptions: Array<{ id: string; amountUsd: string; createdAt: Date }>;
    pendingUsd: number;
    payoutHistory: Array<typeof payouts.$inferSelect>;
  };
  const buckets = new Map<string, Bucket>();
  for (const a of allAffiliates) {
    buckets.set(a.id, { affiliate: a, pendingRedemptions: [], pendingUsd: 0, payoutHistory: [] });
  }
  for (const r of confirmed) {
    if (!r.affiliateId || paidRedemptionIds.has(r.id)) continue;
    const bucket = buckets.get(r.affiliateId);
    if (!bucket) continue;
    const c = Number(r.affiliateCommission ?? 0);
    bucket.pendingRedemptions.push({ id: r.id, amountUsd: String(c.toFixed(2)), createdAt: r.createdAt });
    bucket.pendingUsd += c;
  }
  for (const p of allPayouts) {
    if (!p.affiliateId) continue; // staff payouts are surfaced via /api/payouts/work
    const bucket = buckets.get(p.affiliateId);
    if (!bucket) continue;
    bucket.payoutHistory.push(p);
  }

  const result = Array.from(buckets.values()).map((b) => ({
    affiliate: {
      id: b.affiliate.id,
      name: b.affiliate.name,
      email: b.affiliate.email,
      payoutChain: b.affiliate.payoutChain,
      payoutAddr: b.affiliate.payoutAddr,
    },
    pendingUsd: b.pendingUsd.toFixed(2),
    pendingCount: b.pendingRedemptions.length,
    pendingRedemptions: b.pendingRedemptions.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
    payoutHistory: b.payoutHistory
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .slice(0, 10),
  }));

  // Affiliates with pending balance first; biggest first.
  result.sort((a, b) => Number(b.pendingUsd) - Number(a.pendingUsd));

  // suppress unused
  void inArray; void isNull;
  return NextResponse.json({ affiliates: result });
}

// POST /api/payouts — create a payout for an affiliate. Body:
//   { affiliateId, redemptionIds: string[], txHash?, method?: 'manual' | 'turnkey' }
// Phase 1: only 'manual' is supported (admin pastes the tx hash they
// sent the funds with). Turnkey wiring lands in a later phase. The
// payout row gets status='sent' immediately for manual sends since
// there's no async ack to wait for.
export async function POST(req: Request) {
  let body: {
    affiliateId?: string;
    redemptionIds?: string[];
    txHash?: string;
    method?: "manual" | "turnkey";
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const affiliateId = String(body.affiliateId ?? "");
  const redemptionIds = Array.isArray(body.redemptionIds) ? body.redemptionIds.filter((s) => typeof s === "string") : [];
  const method = body.method ?? "manual";
  const txHash = (body.txHash ?? "").trim() || null;

  if (!affiliateId || redemptionIds.length === 0) {
    return NextResponse.json({ error: "affiliateId + at least one redemptionId required" }, { status: 400 });
  }
  if (method !== "manual") {
    return NextResponse.json({ error: "Only 'manual' payouts are supported right now. Turnkey signing is not wired yet." }, { status: 400 });
  }
  if (!txHash) {
    return NextResponse.json({ error: "txHash required for manual payouts" }, { status: 400 });
  }

  const [aff] = await db.select().from(affiliates).where(eq(affiliates.id, affiliateId)).limit(1);
  if (!aff) return NextResponse.json({ error: "affiliate not found" }, { status: 404 });
  if (!aff.payoutChain || !aff.payoutAddr) {
    return NextResponse.json({ error: "affiliate has no payout chain/address on file" }, { status: 400 });
  }

  // Validate the redemptions: must belong to this affiliate, must be
  // confirmed, must not already be attached to a live payout.
  const reds = await db.select().from(couponRedemptions).where(inArray(couponRedemptions.id, redemptionIds));
  if (reds.length !== redemptionIds.length) {
    return NextResponse.json({ error: "some redemptions not found" }, { status: 400 });
  }
  for (const r of reds) {
    if (r.affiliateId !== affiliateId) return NextResponse.json({ error: "redemption affiliate mismatch" }, { status: 400 });
    if (!r.confirmed) return NextResponse.json({ error: "redemption not confirmed" }, { status: 400 });
  }
  const existingLines = await db.select().from(payoutLines).where(inArray(payoutLines.redemptionId, redemptionIds));
  if (existingLines.length > 0) {
    return NextResponse.json({ error: "one or more redemptions already paid" }, { status: 409 });
  }

  const totalUsd = reds.reduce((acc, r) => acc + Number(r.affiliateCommission ?? 0), 0);
  if (totalUsd <= 0) {
    return NextResponse.json({ error: "total payout is $0" }, { status: 400 });
  }
  const asset = CHAIN_ASSET[aff.payoutChain] ?? aff.payoutChain.toUpperCase();

  const now = new Date();
  const [payoutRow] = await db.insert(payouts).values({
    affiliateId,
    chain: aff.payoutChain,
    asset,
    destinationAddr: aff.payoutAddr,
    amountUsd: totalUsd.toFixed(2),
    method,
    status: "sent",
    txHash,
    sentAt: now,
  }).returning();

  // One line per redemption captures the split if we ever bundle multiple.
  await db.insert(payoutLines).values(
    reds.map((r) => ({
      payoutId: payoutRow.id,
      redemptionId: r.id,
      amountUsd: Number(r.affiliateCommission ?? 0).toFixed(2),
    })),
  );

  await logAdminEvent({
    eventType: "payout_send",
    entityType: "affiliate",
    entityId: affiliateId,
    summary: `Paid ${aff.name} $${totalUsd.toFixed(2)} ${asset} (${aff.payoutChain}) — ${reds.length} redemption${reds.length === 1 ? "" : "s"}`,
    meta: { payoutId: payoutRow.id, affiliateId, totalUsd, chain: aff.payoutChain, method, txHash, redemptionIds },
  });

  return NextResponse.json({ ok: true, payout: payoutRow });
}
