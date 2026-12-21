import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, products } from "@/db/schema";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { productId, email } = (await req.json()) as { productId?: string; email?: string };
    if (!productId || !email) {
      return NextResponse.json({ error: "Missing productId or email" }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 });
    }

    const [p] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!p) return NextResponse.json({ error: "Product not found" }, { status: 404 });
    if (!p.inStock) return NextResponse.json({ error: "Out of stock" }, { status: 409 });

    const apiKey = process.env.NOWPAYMENTS_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "Payments not configured" }, { status: 500 });

    // 1. Create local pending order
    const [order] = await db
      .insert(orders)
      .values({
        customerEmail: email,
        productId: p.id,
        productName: p.name,
        amount: p.price,
        currency: p.currency,
        status: "pending",
        paymentMethod: "nowpayments",
      })
      .returning();

    // 2. Build NowPayments invoice
    const origin = req.headers.get("origin") || `https://${req.headers.get("host")}`;
    const npRes = await fetch("https://api.nowpayments.io/v1/invoice", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        price_amount: Number(p.price),
        price_currency: p.currency.toLowerCase(),
        order_id: order.id,
        order_description: `${p.name} — deathbed`,
        ipn_callback_url: `${origin}/api/webhooks/nowpayments`,
        success_url: `${origin}/order/${order.id}`,
        cancel_url: `${origin}/`,
      }),
    });

    const np = await npRes.json();
    if (!npRes.ok) {
      console.error("NowPayments error:", np);
      return NextResponse.json({ error: np.message || "Failed to create invoice" }, { status: 502 });
    }

    // 3. Save NowPayments invoice id back to order
    await db.update(orders).set({ paymentId: String(np.id) }).where(eq(orders.id, order.id));

    return NextResponse.json({ checkoutUrl: np.invoice_url, orderId: order.id });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e.message || "Server error" }, { status: 500 });
  }
}
