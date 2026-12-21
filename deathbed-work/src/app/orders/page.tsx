import { desc, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, orderLines, type OrderLine } from "@/db/schema";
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
  const enriched = rows.map((o) => ({ ...o, lines: linesByOrder.get(o.id) ?? [] }));

  return (
    <AppShell title="Orders">
      <div style={{ zoom: 0.9 }}>
        <OrdersTable orders={enriched} />
      </div>
    </AppShell>
  );
}
