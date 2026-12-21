import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, orderLines, products, categories } from "@/db/schema";
import AppShell from "../../AppShell";
import { OverviewBook } from "../books";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const ords = await db
    .select({
      id: orders.id,
      amount: orders.amount,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
      fulfillmentStatus: orders.fulfillmentStatus,
      payCurrency: orders.payCurrency,
      productId: orders.productId,
      createdAt: orders.createdAt,
      paidAt: orders.paidAt,
    })
    .from(orders)
    .where(sql`${orders.createdAt} > ${since}`)
    .orderBy(desc(orders.createdAt))
    .limit(2000);

  const lines = ords.length
    ? await db
        .select({
          orderId: orderLines.orderId,
          productId: orderLines.productId,
          productName: orderLines.productName,
          quantity: orderLines.quantity,
          unitPrice: orderLines.unitPrice,
        })
        .from(orderLines)
        .where(sql`${orderLines.orderId} IN ${ords.map((o) => o.id)}`)
    : [];

  const prods = await db
    .select({
      id: products.id,
      name: products.name,
      categoryId: products.categoryId,
      price: products.price,
      originalPrice: products.originalPrice,
    })
    .from(products);
  const cats = await db.select({ id: categories.id, name: categories.name }).from(categories);

  return (
    <AppShell title="Sheet · Overview">
      <Link href="/sheet" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--primary)] mb-4">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        All books
      </Link>
      <OverviewBook orders={ords} lines={lines} products={prods} categories={cats} />
    </AppShell>
  );
}
