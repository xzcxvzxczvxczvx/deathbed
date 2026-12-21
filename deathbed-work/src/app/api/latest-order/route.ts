import { NextResponse } from "next/server";
import { and, desc, ne, or, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { orders } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/latest-order
// Lightweight signal for the order-ringer: the single most recent order that
// has reached "paid" (same condition as the inbox badge) and isn't yet
// fulfilled. The client compares `paidAt` against the last value it saw and
// rings when a newer one appears. Middleware guards the route; no extra auth.
export async function GET() {
  const [row] = await db
    .select({
      id: orders.id,
      productName: orders.productName,
      amount: orders.amount,
      // paidAt is the real "came in" moment; fall back to createdAt for any
      // confirmed order that never had paidAt stamped.
      ts: sql<string>`coalesce(${orders.paidAt}, ${orders.createdAt})`,
    })
    .from(orders)
    .where(
      and(
        ne(orders.fulfillmentStatus, "fulfilled"),
        or(eq(orders.status, "paid"), eq(orders.paymentStatus, "confirmed")),
      ),
    )
    .orderBy(desc(sql`coalesce(${orders.paidAt}, ${orders.createdAt})`))
    .limit(1);

  if (!row) return NextResponse.json({ latest: null });
  return NextResponse.json({
    latest: { id: row.id, ts: row.ts, productName: row.productName, amount: row.amount },
  });
}
