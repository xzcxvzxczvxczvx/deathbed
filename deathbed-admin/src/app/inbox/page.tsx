import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, orderLines, products, type OrderLine } from "@/db/schema";
import AppShell from "../AppShell";
import InboxQueue from "./InboxQueue";

export const dynamic = "force-dynamic";

export default async function InboxHome() {
  // Show orders that are awaiting fulfillment: payment is paid/confirmed
  // but the fulfillment loop hasn't completed yet. Same predicate the
  // /api/inbox-count endpoint uses so the badge matches the visible list.
  const rows = await db
    .select()
    .from(orders)
    .where(
      and(
        ne(orders.fulfillmentStatus, "fulfilled"),
        or(eq(orders.status, "paid"), eq(orders.paymentStatus, "confirmed")),
      ),
    )
    .orderBy(desc(orders.createdAt))
    .limit(200);

  const ids = rows.map((o) => o.id);
  const lines = ids.length
    ? await db.select().from(orderLines).where(inArray(orderLines.orderId, ids))
    : [];
  const linesByOrder = new Map<string, OrderLine[]>();
  for (const l of lines) {
    const arr = linesByOrder.get(l.orderId) ?? [];
    arr.push(l);
    linesByOrder.set(l.orderId, arr);
  }
  const productIds = Array.from(new Set(lines.map((l) => l.productId)));
  const prodRows = productIds.length
    ? await db.select({ id: products.id, instructions: products.instructions }).from(products).where(inArray(products.id, productIds))
    : [];
  const instructionsById = new Map(prodRows.map((p) => [p.id, p.instructions]));

  const enriched = rows.map((o) => ({
    ...o,
    lines: (linesByOrder.get(o.id) ?? []).map((l) => ({
      ...l,
      instructions: instructionsById.get(l.productId) ?? null,
    })),
  }));

  return (
    <AppShell title={`Inbox · ${rows.length}`}>
      <InboxQueue orders={enriched} />
    </AppShell>
  );
}
