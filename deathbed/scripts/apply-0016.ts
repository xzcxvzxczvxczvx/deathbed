import { config } from "dotenv";
config({ path: ".env.local" });
import { readFileSync } from "node:fs";
(async () => {
  const { db } = await import("../src/db/client");
  const { sql } = await import("drizzle-orm");
  const file = readFileSync("drizzle/0016_affiliate_staff_link.sql", "utf8");
  for (const stmt of file.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
    console.log("→", stmt.slice(0, 80));
    await db.execute(sql.raw(stmt));
  }
  console.log("done");
})();
