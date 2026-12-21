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

// Reverse of /api/test/advance — walks the state machine backward one step.
// Only operates on test orders to keep this from ever touching a real customer.
//
// Reverse sequence:
//   confirmed/fulfilled        -> confirmed/processing  (clears deliverable)
//   confirmed/processing       -> confirming/awaiting_payment
//   confirming/awaiting_payment-> waiting/awaiting_payment
//   waiting/awaiting_payment   -> noop
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = devOnly();
  if (gate) return gate;

  const { id } = await params;

  const [o] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!o) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const isTest = o.productId === "test-checkout" || (o.notes ?? "").includes("test-mode-order");
  if (!isTest) {
    return NextResponse.json({ error: "revert is only allowed on test orders" }, { status: 403 });
  }

  const now = new Date();
  const events = Array.isArray(o.fulfillmentEvents) ? [...o.fulfillmentEvents] : [];

  let paymentStatus: PaymentState = o.paymentStatus as PaymentState;
  let fulfillmentStatus: FulfillmentState = o.fulfillmentStatus as FulfillmentState;
  const update: Partial<typeof orders.$inferInsert> = {};

  if (paymentStatus === "confirmed" && fulfillmentStatus === "fulfilled") {
    fulfillmentStatus = "processing";
    update.status = "paid";
    update.deliveredAt = null;
    update.deliverable = null;
    events.push({ stage: "test:revert→processing", at: now.toISOString(), by: "test-harness" });
  } else if (paymentStatus === "confirmed" && fulfillmentStatus === "processing") {
    paymentStatus = "confirming";
    fulfillmentStatus = "awaiting_payment";
    update.status = "pending";
    update.paidAt = null;
    update.cryptoTx = null;
    events.push({ stage: "test:revert→confirming", at: now.toISOString(), by: "test-harness" });
  } else if (paymentStatus === "confirming") {
    paymentStatus = "waiting";
    events.push({ stage: "test:revert→waiting", at: now.toISOString(), by: "test-harness" });
  } else {
    return NextResponse.json({ ok: true, noop: true, paymentStatus, fulfillmentStatus });
  }

  update.paymentStatus = paymentStatus;
  update.fulfillmentStatus = fulfillmentStatus;
  update.fulfillmentEvents = events;

  await db.update(orders).set(update).where(eq(orders.id, id));

  return NextResponse.json({ ok: true, paymentStatus, fulfillmentStatus });
}
