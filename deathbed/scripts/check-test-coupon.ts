import { config } from "dotenv";
config({ path: ".env.local" });
import { sql } from "drizzle-orm";
(async () => {
  const { db } = await import("../src/db/client");
  const { coupons } = await import("../src/db/schema");
  const rows = await db.select().from(coupons).where(sql`lower(code) = 'test10'`);
  console.log(rows);
  process.exit(0);
})();
