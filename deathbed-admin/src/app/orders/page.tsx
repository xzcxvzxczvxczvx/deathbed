import { desc, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, orderLines, products, type OrderLine } from "@/db/schema";
import OrdersTable from "./OrdersTable";
import AppShell from "../AppShell";

export const dynamic = "force-dynamic";

export default async function WorkHome() {
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(200);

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

  // Pull fulfillment instructions per product so the admin can see the
  // same delivery script the customer's receipt page renders.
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
    <AppShell title="Orders">
      <div style={{ zoom: 0.9 }}>
        <OrdersTable orders={enriched} />
      </div>
    </AppShell>
  );
}
