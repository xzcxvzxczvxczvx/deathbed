import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, type PaymentState, type FulfillmentState } from "@/db/schema";

export const runtime = "nodejs";

function devOnly(): NextResponse | null {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return null;
}

// Advances a test order through the pipeline one step. Guards against running
// on non-test orders so this can't be used to break a real customer's order.
//
// Sequence:
//   waiting/awaiting_payment   -> confirming/awaiting_payment
//   confirming/awaiting_payment-> confirmed/processing
//   confirmed/processing       -> confirmed/fulfilled  (sets a fake deliverable)
//   confirmed/fulfilled        -> noop
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = devOnly();
  if (gate) return gate;

  const { id } = await params;

  const [o] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!o) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const isTest = o.productId === "test-checkout" || (o.notes ?? "").includes("test-mode-order");
  if (!isTest) {
    return NextResponse.json({ error: "advance is only allowed on test orders" }, { status: 403 });
  }

  const now = new Date();
  const events = Array.isArray(o.fulfillmentEvents) ? [...o.fulfillmentEvents] : [];

  let paymentStatus: PaymentState = o.paymentStatus as PaymentState;
  let fulfillmentStatus: FulfillmentState = o.fulfillmentStatus as FulfillmentState;
  const update: Partial<typeof orders.$inferInsert> = {};

  if (paymentStatus === "waiting") {
    paymentStatus = "confirming";
    events.push({ stage: "payment:confirming", at: now.toISOString(), by: "test-harness" });
  } else if (paymentStatus === "confirming") {
    paymentStatus = "confirmed";
    fulfillmentStatus = "processing";
    update.status = "paid";
    update.paidAt = now;
    update.cryptoTx = "0xtestfaketestfaketestfaketestfaketestfaketestfaketestfake";
    events.push({ stage: "payment:confirmed", at: now.toISOString(), by: "test-harness" });
    events.push({ stage: "fulfillment:processing", at: now.toISOString(), by: "test-harness" });
  } else if (paymentStatus === "confirmed" && fulfillmentStatus !== "fulfilled") {
    fulfillmentStatus = "fulfilled";
    update.status = "delivered";
    update.deliveredAt = now;
    update.deliverable = `TEST-DELIVERABLE-${Date.now()}`;
    events.push({ stage: "fulfillment:fulfilled", at: now.toISOString(), by: "test-harness" });
  } else {
    return NextResponse.json({ ok: true, noop: true, paymentStatus, fulfillmentStatus });
  }

  update.paymentStatus = paymentStatus;
  update.fulfillmentStatus = fulfillmentStatus;
  update.fulfillmentEvents = events;

  await db.update(orders).set(update).where(eq(orders.id, id));

  return NextResponse.json({ ok: true, paymentStatus, fulfillmentStatus });
}
