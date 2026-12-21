import { config } from "dotenv";
config({ path: ".env.local" });
(async () => {
  const { db } = await import("../src/db/client");
  const { orders } = await import("../src/db/schema");
  const { like, desc } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(orders)
    .where(like(orders.notes, "%test-seed-order%"))
    .orderBy(desc(orders.createdAt));
  console.log("count:", rows.length);
  for (const r of rows) {
    console.log(" -", r.id.slice(0, 8), r.status, "$" + r.amount, "·", r.productName);
  }
  process.exit(0);
})();
