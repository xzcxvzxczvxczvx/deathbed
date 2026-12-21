import { NextResponse } from "next/server";
import { eq, and, sql, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { affiliates, coupons, couponRedemptions, payouts, payoutLines } from "@/db/schema";
import { getCurrentAffiliate } from "@/db/current-affiliate";

export const runtime = "nodejs";

// Single roll-up endpoint the dashboard calls. Returns the affiliate's
// profile, their coupons, redemption history, and earnings split into
// (paid / pending). "Pending" = confirmed redemptions not yet attached to
// a sent/confirmed payout; "Paid" = the sum of payout_lines for payouts
// in sent/confirmed status.
export async function GET() {
  const me = await getCurrentAffiliate();
  if (!me) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const affId = me.affiliateId;

  const myCoupons = await db.select().from(coupons).where(eq(coupons.affiliateId, affId));
  const redemptions = await db
    .select()
    .from(couponRedemptions)
    .where(eq(couponRedemptions.affiliateId, affId));

  // Earnings ledger: any confirmed redemption counts toward "lifetime".
  // Subtract whatever's already been paid out (payout_lines linked to
  // payouts not in 'failed' status) to get pending.
  const myPayouts = await db.select().from(payouts).where(eq(payouts.affiliateId, affId));
  const livePayoutIds = myPayouts.filter((p) => p.status !== "failed").map((p) => p.id);
  const paidLines = livePayoutIds.length
    ? await db.select().from(payoutLines).where(inArray(payoutLines.payoutId, livePayoutIds))
    : [];
  const paidRedemptionIds = new Set(paidLines.map((l) => l.redemptionId));

  let lifetimeUsd = 0;
  let pendingUsd = 0;
  for (const r of redemptions) {
    if (!r.confirmed) continue;
    const c = Number(r.affiliateCommission ?? 0);
    lifetimeUsd += c;
    if (!paidRedemptionIds.has(r.id)) pendingUsd += c;
  }
  const paidUsd = lifetimeUsd - pendingUsd;

  return NextResponse.json({
    affiliate: {
      id: me.affiliateId,
      name: me.affiliate.name,
      email: me.affiliate.email,
      payoutAddr: me.affiliate.payoutAddr,
      payoutChain: me.affiliate.payoutChain,
      commissionPct: me.affiliate.commissionPct,
    },
    coupons: myCoupons.map((c) => ({
      id: c.id,
      code: c.code,
      active: c.active,
      redeemedCount: c.redeemedCount,
      maxRedemptions: c.maxRedemptions,
      commissionPctOverride: c.commissionPctOverride,
    })),
    earnings: {
      lifetimeUsd: lifetimeUsd.toFixed(2),
      paidUsd: paidUsd.toFixed(2),
      pendingUsd: pendingUsd.toFixed(2),
    },
    payouts: myPayouts
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .map((p) => ({
        id: p.id,
        createdAt: p.createdAt,
        sentAt: p.sentAt,
        confirmedAt: p.confirmedAt,
        chain: p.chain,
        asset: p.asset,
        amountUsd: p.amountUsd,
        status: p.status,
        txHash: p.txHash,
        destinationAddr: p.destinationAddr,
      })),
    recentRedemptions: redemptions
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .slice(0, 20)
      .map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        confirmed: r.confirmed,
        commissionAmount: r.affiliateCommission,
        discountApplied: r.discountApplied,
        paid: paidRedemptionIds.has(r.id),
      })),
  });
  // suppress unused import if `and`/`sql` not referenced
  void and; void sql;
}
