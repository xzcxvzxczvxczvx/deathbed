import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { couponRedemptions, coupons, orders } from "@/db/schema";

export const runtime = "nodejs";

// GET /api/affiliates/[id]/redemptions — every redemption credited to this
// affiliate across every coupon they've ever owned. Includes the coupon
// code at the time of redemption so reassigning a code later doesn't lose
// the historical attribution.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rows = await db
    .select({
      id: couponRedemptions.id,
      orderId: couponRedemptions.orderId,
      couponCode: coupons.code,
      customerEmail: couponRedemptions.customerEmail,
      discountApplied: couponRedemptions.discountApplied,
      affiliateCommission: couponRedemptions.affiliateCommission,
      confirmed: couponRedemptions.confirmed,
      createdAt: couponRedemptions.createdAt,
      confirmedAt: couponRedemptions.confirmedAt,
      orderTotal: orders.amount,
      productName: orders.productName,
      orderStatus: orders.status,
    })
    .from(couponRedemptions)
    .leftJoin(coupons, eq(couponRedemptions.couponId, coupons.id))
    .leftJoin(orders, eq(couponRedemptions.orderId, orders.id))
    .where(eq(couponRedemptions.affiliateId, id))
    .orderBy(desc(couponRedemptions.createdAt));
  return NextResponse.json({ redemptions: rows });
}
