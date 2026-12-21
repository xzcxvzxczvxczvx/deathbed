import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, orderLines } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";
import { getCurrentStaff } from "@/db/current-staff";

export const runtime = "nodejs";

// Manual fulfillment shortcut. Stamps the legacy order-level deliverable
// and also marks every existing order_line as fulfilled with the same
// payload so the customer status page renders it under each line.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { deliverable } = (await req.json()) as { deliverable?: string };
  const trimmed = deliverable?.trim();
  if (!trimmed) return NextResponse.json({ error: "Missing deliverable" }, { status: 400 });

  const now = new Date();
  const [existing] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const events = Array.isArray(existing.fulfillmentEvents) ? [...existing.fulfillmentEvents] : [];
  events.push({ stage: "fulfillment:fulfilled", at: now.toISOString(), by: "admin:manual" });

  await db
    .update(orders)
    .set({
      deliverable: trimmed,
      status: "delivered",
      deliveredAt: now,
      fulfillmentStatus: "fulfilled",
      fulfillmentEvents: events,
    })
    .where(eq(orders.id, id));

  // Stamp every line as fulfilled with the same payload so the customer
  // status page's per-line renderer picks it up. Splits on newlines if the
  // admin pasted multiple keys in one go.
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, id));
  const split = trimmed.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  for (const l of lines) {
    const existingDeliverables = Array.isArray(l.deliverables) ? (l.deliverables as string[]) : [];
    if (existingDeliverables.length > 0) continue; // already populated by webhook
    const slice = split.length > 0 ? split.slice(0, l.quantity) : [trimmed];
    await db
      .update(orderLines)
      .set({ deliverables: slice, fulfillmentStatus: "fulfilled" })
      .where(eq(orderLines.id, l.id));
  }

  const staff = await getCurrentStaff();
  await logAdminEvent({
    eventType: "order_deliver",
    entityType: "order",
    entityId: id,
    summary: staff
      ? `${staff.name} delivered order ${id.slice(0, 8)} — ${existing.productName}`
      : `Delivered order ${id.slice(0, 8)} — ${existing.productName}`,
    meta: {
      orderId: id,
      productName: existing.productName,
      amount: existing.amount,
      staffId: staff?.id ?? null,
      staffName: staff?.name ?? null,
    },
  });

  return NextResponse.json({ ok: true });
}
