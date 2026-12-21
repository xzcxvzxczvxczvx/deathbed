import { config } from "dotenv";
config({ path: ".env.local" });

(async () => {
  const { db } = await import("../src/db/client");
  const { orders } = await import("../src/db/schema");
  const { desc } = await import("drizzle-orm");
  const rows = await db.select({
    id: orders.id,
    email: orders.customerEmail,
    productName: orders.productName,
    status: orders.status,
    createdAt: orders.createdAt,
  }).from(orders).orderBy(desc(orders.createdAt)).limit(15);
  for (const r of rows) {
    console.log(`${r.id.slice(0,8)}  ${(r.email ?? "<null>").padEnd(28)} ${r.status.padEnd(10)} ${r.productName}`);
  }
})();
