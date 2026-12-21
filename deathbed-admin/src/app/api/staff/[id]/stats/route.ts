import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { adminEvents } from "@/db/schema";

export const runtime = "nodejs";

// Per-staff performance counters. Aggregated from admin_events.meta.staffId.
// Counts only the actions the user asked about:
//   • orders delivered  (event_type = order_deliver)
//   • reviews approved  (event_type = review_approve)
//   • coupons created   (event_type = coupon_create)
// Returns totals + the most recent 50 attributed events for the detail row.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const counts = await db
    .select({
      eventType: adminEvents.eventType,
      n: sql<number>`count(*)`.as("n"),
    })
    .from(adminEvents)
    .where(sql`${adminEvents.meta}->>'staffId' = ${id}`)
    .groupBy(adminEvents.eventType);

  const byType: Record<string, number> = {};
  for (const c of counts) byType[c.eventType] = Number(c.n);

  const recent = await db
    .select()
    .from(adminEvents)
    .where(sql`${adminEvents.meta}->>'staffId' = ${id}`)
    .orderBy(sql`${adminEvents.createdAt} desc`)
    .limit(50);

  return NextResponse.json({
    ordersDelivered: byType.order_deliver ?? 0,
    reviewsApproved: byType.review_approve ?? 0,
    couponsCreated: byType.coupon_create ?? 0,
    couponsUpdated: byType.coupon_update ?? 0,
    couponsDeleted: byType.coupon_delete ?? 0,
    affiliatesCreated: byType.affiliate_create ?? 0,
    rolesCreated: byType.role_create ?? 0,
    logins: byType.staff_login ?? 0,
    recent,
  });
}
