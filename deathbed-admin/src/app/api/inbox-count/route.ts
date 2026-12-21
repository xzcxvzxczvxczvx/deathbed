import { NextResponse } from "next/server";
import { and, ne, or, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { orders } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Count of orders the queue should currently surface: payment is in or past
// the confirmed state AND fulfillment hasn't completed. The middleware
// guards the route; no extra auth here.
export async function GET() {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(orders)
    .where(
      and(
        ne(orders.fulfillmentStatus, "fulfilled"),
        or(eq(orders.status, "paid"), eq(orders.paymentStatus, "confirmed")),
      ),
    );
  return NextResponse.json({ count: row?.n ?? 0 });
}
