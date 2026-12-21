import { asc, sql, isNull, and } from "drizzle-orm";
import { db } from "@/db/client";
import { products, productKeys, categories } from "@/db/schema";
import AppShell from "../AppShell";
import InventoryEditor from "./InventoryEditor";

export const dynamic = "force-dynamic";

export default async function InventoryHome() {
  const prods = await db
    .select()
    .from(products)
    .orderBy(asc(products.sortOrder), asc(products.name));
  const cats = await db.select().from(categories).orderBy(asc(categories.sortOrder));

  // Available key pool count per product (unassigned rows in product_keys).
  // Surfaced next to the in-stock toggle so workers can see whether the
  // automatic fulfillment loop has anything to claim.
  const keyCounts = await db
    .select({
      productId: productKeys.productId,
      n: sql<number>`count(*)::int`,
    })
    .from(productKeys)
    .where(and(isNull(productKeys.assignedOrderId)))
    .groupBy(productKeys.productId);
  const keyCountByProduct = new Map<string, number>(
    keyCounts.map((r) => [r.productId, r.n]),
  );

  return (
    <AppShell title="Inventory">
      <InventoryEditor
        products={prods}
        categories={cats}
        keyCounts={Object.fromEntries(keyCountByProduct)}
      />
    </AppShell>
  );
}
