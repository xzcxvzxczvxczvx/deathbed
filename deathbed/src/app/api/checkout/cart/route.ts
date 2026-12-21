import { NextResponse } from "next/server";
import { inArray, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, products, orderLines } from "@/db/schema";
import { validateCoupon, applyAndRecord } from "@/db/coupons";

export const runtime = "nodejs";
export const maxDuration = 30;

type CartLine = { productId: string; quantity: number };

export async function POST(req: Request) {
  try {
    const { items, email, payCurrency, testMode, couponCode } = (await req.json()) as {
      items?: CartLine[];
      email?: string;
      payCurrency?: string;
      testMode?: boolean;
      couponCode?: string;
    };
    const isTestMode = testMode === true && process.env.NODE_ENV !== "production";

    if (!items?.length || !payCurrency) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }
    const sanitized = items
      .filter((i) => i.productId && i.quantity > 0)
      .map((i) => ({ productId: i.productId, quantity: Math.min(99, Math.floor(i.quantity)) }));
    if (!sanitized.length) {
      return NextResponse.json({ error: "Empty cart" }, { status: 400 });
    }

    const ids = Array.from(new Set(sanitized.map((i) => i.productId)));
    const rows = await db.select().from(products).where(inArray(products.id, ids));
    const byId = new Map(rows.map((r) => [r.id, r]));

    for (const line of sanitized) {
      const p = byId.get(line.productId);
      if (!p) return NextResponse.json({ error: `Product not found: ${line.productId}` }, { status: 404 });
      if (!p.inStock) return NextResponse.json({ error: `Out of stock: ${p.name}` }, { status: 409 });
    }

    // Currency must match across all items (we only support one).
    const currencies = new Set(sanitized.map((l) => byId.get(l.productId)!.currency));
    if (currencies.size > 1) {
      return NextResponse.json({ error: "Mixed-currency carts not supported" }, { status: 400 });
    }
    const currency = [...currencies][0];

    // Sum total
    const subtotal = Math.round(
      sanitized.reduce((sum, l) => {
        const p = byId.get(l.productId)!;
        return sum + Number(p.price) * l.quantity;
      }, 0) * 100,
    ) / 100;

    // Server-authoritative coupon validation. Bad code → 400; the user
    // explicitly typed it so we don't silently drop it.
    const couponValidation = couponCode
      ? await validateCoupon(couponCode, subtotal)
      : null;
    if (couponCode && couponValidation && !couponValidation.valid) {
      return NextResponse.json({ error: couponValidation.reason }, { status: 400 });
    }
    const totalNum =
      couponValidation && couponValidation.valid
        ? couponValidation.finalTotal
        : subtotal;
    const totalStr = totalNum.toFixed(2);

    const apiKey = process.env.NOWPAYMENTS_API_KEY;
    if (!apiKey && !isTestMode) return NextResponse.json({ error: "Payments not configured" }, { status: 500 });

    // Combined order summary
    const summary = sanitized
      .map((l) => {
        const p = byId.get(l.productId)!;
        return l.quantity > 1 ? `${p.name} ×${l.quantity}` : p.name;
      })
      .join(", ");
    const firstProductId = sanitized[0].productId;
    const productName =
      sanitized.length === 1 && sanitized[0].quantity === 1
        ? byId.get(firstProductId)!.name
        : `Cart: ${summary}`;

    const [order] = await db
      .insert(orders)
      .values({
        customerEmail: email || null,
        productId: firstProductId,
        productName,
        amount: totalStr,
        currency,
        status: "pending",
        paymentMethod: "nowpayments",
        payCurrency: payCurrency.toLowerCase(),
        paymentStatus: "waiting",
        fulfillmentStatus: "awaiting_payment",
        ...(isTestMode ? { paymentId: `test-${Date.now()}` } : {}),
        notes: isTestMode
          ? JSON.stringify({ cart: sanitized }) + " | test-mode-order"
          : JSON.stringify({ cart: sanitized }),
      })
      .returning();

    // One order_line per cart item — fulfillment runs per line.
    const linesToInsert = sanitized.map((l) => {
      const p = byId.get(l.productId)!;
      return {
        orderId: order.id,
        productId: p.id,
        productName: p.name,
        quantity: l.quantity,
        unitPrice: String(Number(p.price).toFixed(2)),
      };
    });
    console.log("[cart-checkout] order created:", order.id, "lines:", linesToInsert.map((l) => `${l.productName}×${l.quantity}`));
    await db.insert(orderLines).values(linesToInsert);
    console.log("[cart-checkout] order_lines inserted for", order.id, "count:", linesToInsert.length);

    if (couponValidation && couponValidation.valid) {
      await applyAndRecord({
        validation: couponValidation,
        orderId: order.id,
        customerEmail: email || null,
      });
    }

    if (isTestMode) {
      return NextResponse.json({
        orderId: order.id,
        payAddress: "bc1qtest0000000000000000000000000000testxyz",
        payAmount: 0.00001234,
        payCurrency: payCurrency.toLowerCase(),
        paymentId: `test-${order.id.slice(0, 8)}`,
        expiresAt: null,
      });
    }

    const origin = req.headers.get("origin") || `https://${req.headers.get("host")}`;
    const npRes = await fetch("https://api.nowpayments.io/v1/payment", {
      method: "POST",
      headers: { "x-api-key": apiKey!, "Content-Type": "application/json" },
      body: JSON.stringify({
        price_amount: Number(totalStr),
        price_currency: currency.toLowerCase(),
        pay_currency: payCurrency.toLowerCase(),
        order_id: order.id,
        order_description: productName.slice(0, 200),
        ipn_callback_url: `${origin}/api/webhooks/nowpayments`,
      }),
    });

    const np = await npRes.json();
    if (!npRes.ok) {
      console.error("NowPayments payment error:", np);
      return NextResponse.json({ error: np.message || "Failed to create payment" }, { status: 502 });
    }

    await db
      .update(orders)
      .set({
        paymentId: String(np.payment_id),
        payAmount: np.pay_amount != null ? String(np.pay_amount) : null,
      })
      .where(eq(orders.id, order.id));

    return NextResponse.json({
      orderId: order.id,
      payAddress: np.pay_address,
      payAmount: np.pay_amount,
      payCurrency: np.pay_currency,
      paymentId: np.payment_id,
      expiresAt: np.expiration_estimate_date || null,
    });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e.message || "Server error" }, { status: 500 });
  }
}
