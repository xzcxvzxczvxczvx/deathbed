import { config } from "dotenv";
config({ path: ".env.local" });
(async () => {
  const { db } = await import("../src/db/client");
  const { coupons, couponRedemptions } = await import("../src/db/schema");
  const { sql, eq } = await import("drizzle-orm");
  const all = await db.select().from(coupons);
  for (const c of all) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)`.as("count") })
      .from(couponRedemptions)
      .where(eq(couponRedemptions.couponId, c.id));
    await db.update(coupons).set({ redeemedCount: Number(count) }).where(eq(coupons.id, c.id));
    console.log(`${c.code}: redeemedCount = ${Number(count)}`);
  }
  process.exit(0);
})();
