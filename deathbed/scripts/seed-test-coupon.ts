// One-shot seed: an affiliate named "Test Affiliate" with a 25% commission,
// and a coupon "TEST10" that gives 10% off and credits that affiliate.
// Idempotent — skips if rows already exist.
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq, sql } from "drizzle-orm";

(async () => {
  const { db } = await import("../src/db/client");
  const { affiliates, coupons } = await import("../src/db/schema");

  let [aff] = await db.select().from(affiliates).where(eq(affiliates.name, "Test Affiliate")).limit(1);
  if (!aff) {
    [aff] = await db.insert(affiliates).values({
      name: "Test Affiliate",
      email: "test@example.com",
      payoutAddr: "bc1qtest0000000000000000000000000000testxyz",
      commissionPct: "25.00",
      notes: "Seeded for local test.",
    }).returning();
    console.log("created affiliate:", aff.id);
  } else {
    console.log("affiliate exists:", aff.id);
  }

  const [existing] = await db.select().from(coupons).where(sql`lower(${coupons.code}) = 'test10'`).limit(1);
  if (!existing) {
    const [c] = await db.insert(coupons).values({
      code: "TEST10",
      discountType: "percent",
      discountValue: "10.00",
      affiliateId: aff.id,
      active: true,
      notes: "Seeded for local test.",
    }).returning();
    console.log("created coupon:", c.code, c.id);
  } else {
    console.log("coupon exists:", existing.code, existing.id);
  }

  console.log("done");
  process.exit(0);
})();
