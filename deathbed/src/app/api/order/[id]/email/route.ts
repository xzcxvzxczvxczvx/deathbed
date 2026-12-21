import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders } from "@/db/schema";

export const runtime = "nodejs";

// Customer-set optional email on an order. The UUID in the URL is the
// access control — anyone with the order link can update its email.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let body: { email?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const raw = typeof body.email === "string" ? body.email.trim() : "";
  // Empty string = clear email
  if (raw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  // Refuse updates once the order has moved past awaiting_payment so we don't
  // change delivery details after fulfillment has started.
  const [existing] = await db
    .select({ fulfillmentStatus: orders.fulfillmentStatus })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (existing.fulfillmentStatus !== "awaiting_payment") {
    return NextResponse.json({ error: "Order is already processing — email is locked" }, { status: 409 });
  }

  await db
    .update(orders)
    .set({ customerEmail: raw || null })
    .where(eq(orders.id, id));

  return NextResponse.json({ ok: true, email: raw || null });
}
