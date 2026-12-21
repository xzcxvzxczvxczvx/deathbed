import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { couponRedemptions, orders } from "@/db/schema";

export const runtime = "nodejs";

// GET /api/coupons/[id]/redemptions — full redemption history for one coupon,
// joined with the order so the admin sees what was bought and what state
// it's in. Newest first.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rows = await db
    .select({
      id: couponRedemptions.id,
      orderId: couponRedemptions.orderId,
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
    .leftJoin(orders, eq(couponRedemptions.orderId, orders.id))
    .where(eq(couponRedemptions.couponId, id))
    .orderBy(desc(couponRedemptions.createdAt));
  return NextResponse.json({ redemptions: rows });
}
