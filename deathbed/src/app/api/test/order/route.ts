import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, products } from "@/db/schema";

export const runtime = "nodejs";

// Production gate: refuse outside local dev so deployed builds can't spawn
// fake orders.
function devOnly(): NextResponse | null {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return null;
}

// Mints a fake "test-checkout" order in the `waiting` state. Returns its UUID
// so the caller can redirect to /shop/<id> and watch the status page render.
// Test-only — DELETE the testing category before going to production.
export async function POST() {
  const gate = devOnly();
  if (gate) return gate;

  const [p] = await db.select().from(products).where(eq(products.id, "test-checkout")).limit(1);
  if (!p) {
    return NextResponse.json({ error: "Test product missing — run seed-shop.ts" }, { status: 503 });
  }

  const [row] = await db
    .insert(orders)
    .values({
      customerEmail: "test@deathbed.local",
      productId: p.id,
      productName: p.name,
      amount: "0.00",
      currency: "USD",
      status: "pending",
      paymentMethod: "nowpayments",
      payCurrency: "btc",
      paymentId: `test-${Date.now()}`,
      paymentStatus: "waiting",
      fulfillmentStatus: "awaiting_payment",
      fulfillmentEvents: [{ stage: "test:created", at: new Date().toISOString(), by: "test-harness" }],
      notes: "test-mode-order",
    })
    .returning({ id: orders.id });

  return NextResponse.json({ orderId: row.id });
}
