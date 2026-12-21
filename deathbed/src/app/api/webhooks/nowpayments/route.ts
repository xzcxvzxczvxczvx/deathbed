import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, webhookEvents, orderLines, type PaymentState, type FulfillmentState } from "@/db/schema";
import { confirmRedemptionsForOrder } from "@/db/coupons";
import { notifySale } from "@/lib/telegram";

export const runtime = "nodejs";

function verifySignature(rawBody: string, signature: string | null, secret: string) {
  if (!signature) return false;
  // NowPayments uses HMAC-SHA512 over the sorted JSON body
  const parsed = JSON.parse(rawBody);
  const sorted = JSON.stringify(parsed, Object.keys(parsed).sort());
  const hmac = crypto.createHmac("sha512", secret).update(sorted).digest("hex");
  return hmac === signature;
}

// Map NowPayments IPN statuses to our payment_status enum.
function mapPaymentState(npStatus: string): PaymentState | null {
  switch (npStatus) {
    case "waiting": return "waiting";
    case "confirming":
    case "sending":
    case "partially_paid":
      return "confirming";
    case "confirmed":
    case "finished":
      return "confirmed";
    case "failed":
      return "failed";
    case "expired":
      return "expired";
    case "refunded":
      return "refunded";
    default:
      return null;
  }
}

// Atomically claim a key from the pool for this order. Uses SELECT … FOR UPDATE
// SKIP LOCKED so two concurrent webhooks can't claim the same row.
async function tryClaimKey(productId: string, orderId: string): Promise<string | null> {
  const result = await db.execute<{ key_value: string }>(sql`
    UPDATE product_keys
    SET assigned_order_id = ${orderId}, assigned_at = NOW()
    WHERE id = (
      SELECT id FROM product_keys
      WHERE product_id = ${productId} AND assigned_order_id IS NULL
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING key_value
  `);
  const rows = (result as unknown as { rows: Array<{ key_value: string }> }).rows ?? (result as unknown as Array<{ key_value: string }>);
  const row = Array.isArray(rows) ? rows[0] : undefined;
  return row?.key_value ?? null;
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("x-nowpayments-sig");

  // Persist raw event for audit
  await db.insert(webhookEvents).values({ source: "nowpayments", payload: rawBody });

  const ipnSecret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (ipnSecret) {
    if (!verifySignature(rawBody, sig, ipnSecret)) {
      return NextResponse.json({ error: "Bad signature" }, { status: 401 });
    }
  } else {
    console.warn("NOWPAYMENTS_IPN_SECRET not set — accepting webhook without verification");
  }

  let body: { order_id?: string; payment_status?: string; outcome?: { hash?: string }; txid?: string; pay_amount?: number | string; actually_paid?: number | string };
  try { body = JSON.parse(rawBody); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const orderId = body.order_id;
  const npStatus = String(body.payment_status || "").toLowerCase();
  if (!orderId) return NextResponse.json({ ok: true });

  const paymentState = mapPaymentState(npStatus);
  if (!paymentState) return NextResponse.json({ ok: true, ignored: npStatus });

  // Load current order to know productId + current fulfillment state for idempotency.
  const [existing] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!existing) return NextResponse.json({ ok: true, ignored: "no_order" });

  // First time we observe this order reaching "confirmed" — used to fire the
  // sale notification exactly once (the IPN can be delivered multiple times).
  const firstConfirm = paymentState === "confirmed" && existing.paymentStatus !== "confirmed";

  const now = new Date();
  const events = Array.isArray(existing.fulfillmentEvents) ? [...existing.fulfillmentEvents] : [];
  events.push({ stage: `payment:${paymentState}`, at: now.toISOString(), by: "nowpayments" });

  const update: Partial<typeof orders.$inferInsert> = {
    paymentStatus: paymentState,
    fulfillmentEvents: events,
  };

  // Fill / refresh the crypto-denominated amount as soon as NowPayments
  // gives us a real figure. actually_paid takes precedence (the on-chain
  // amount we actually observed) since pay_amount is just the original quote.
  const paid = body.actually_paid ?? body.pay_amount;
  if (paid != null && paid !== "" && (!existing.payAmount || body.actually_paid != null)) {
    update.payAmount = String(paid);
  }

  if (paymentState === "confirmed") {
    update.status = "paid";
    update.paidAt = now;
    if (body.outcome?.hash || body.txid) update.cryptoTx = body.outcome?.hash || body.txid || null;

    // Flip any pending coupon redemptions on this order to confirmed so the
    // affiliate's balance only ever counts paid orders. Idempotent — re-runs
    // are no-ops because we only touch rows where confirmed=false.
    await confirmRedemptionsForOrder(orderId);

    // Already fulfilled? Don't double-deliver — webhook can fire twice.
    if (existing.fulfillmentStatus !== "fulfilled") {
      // Load lines for this order. New flow uses order_lines; legacy orders
      // (predating the table) fall back to a synthetic line built from order.
      const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId));
      const effectiveLines = lines.length > 0
        ? lines
        : [{ id: "legacy", productId: existing.productId, quantity: 1, deliverables: [] as string[] }];

      let allFulfilled = true;
      let anyFulfilled = false;
      const aggregatedDeliverables: string[] = [];

      for (const line of effectiveLines) {
        const claimed: string[] = Array.isArray((line as { deliverables?: unknown }).deliverables)
          ? [...((line as { deliverables: string[] }).deliverables)]
          : [];
        const needed = line.quantity - claimed.length;
        for (let i = 0; i < needed; i++) {
          const key = await tryClaimKey(line.productId, orderId);
          if (!key) break;
          claimed.push(key);
        }
        if (claimed.length === line.quantity) anyFulfilled = true;
        if (claimed.length < line.quantity) allFulfilled = false;
        aggregatedDeliverables.push(...claimed);

        // Persist deliverables back onto the line row.
        if (line.id !== "legacy") {
          const lineStatus: FulfillmentState =
            claimed.length === line.quantity ? "fulfilled" :
            claimed.length === 0 ? "awaiting_stock" : "processing";
          await db
            .update(orderLines)
            .set({ deliverables: claimed, fulfillmentStatus: lineStatus })
            .where(eq(orderLines.id, line.id));
        }
      }

      if (allFulfilled) {
        update.fulfillmentStatus = "fulfilled" as FulfillmentState;
        update.deliverable = aggregatedDeliverables.join("\n");
        update.deliveredAt = now;
        update.status = "delivered";
        events.push({ stage: "fulfillment:fulfilled", at: now.toISOString(), by: "system:auto" });
      } else if (anyFulfilled) {
        update.fulfillmentStatus = "processing" as FulfillmentState;
        if (aggregatedDeliverables.length > 0) update.deliverable = aggregatedDeliverables.join("\n");
        events.push({ stage: "fulfillment:partial", at: now.toISOString(), by: "system" });
      } else {
        update.fulfillmentStatus = "processing" as FulfillmentState;
        events.push({ stage: "fulfillment:awaiting_manual", at: now.toISOString(), by: "system" });
      }
    }
  } else if (paymentState === "failed" || paymentState === "expired") {
    update.status = "failed";
    update.fulfillmentStatus = "cancelled" as FulfillmentState;
  } else if (paymentState === "refunded") {
    update.status = "refunded";
    update.fulfillmentStatus = "cancelled" as FulfillmentState;
  } else if (paymentState === "confirming" && existing.fulfillmentStatus === "awaiting_payment") {
    // Don't change fulfillment yet — still waiting on confirmations.
  }

  await db.update(orders).set(update).where(eq(orders.id, orderId));

  // Notify the sales bot once, after the sale is committed. Fail-open: notifySale
  // never throws, so a Telegram outage can't affect the webhook response.
  if (firstConfirm) {
    await notifySale({
      orderId,
      productName: existing.productName,
      amount: existing.amount,
      currency: existing.currency,
      payCurrency: existing.payCurrency,
      payAmount: update.payAmount ?? existing.payAmount,
      fulfillment: update.fulfillmentStatus ?? existing.fulfillmentStatus,
      couponCode: existing.couponCode,
    });
  }

  return NextResponse.json({ ok: true, payment: paymentState, fulfillment: update.fulfillmentStatus ?? existing.fulfillmentStatus });
}
