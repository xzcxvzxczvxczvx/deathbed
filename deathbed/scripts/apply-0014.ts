import { config } from "dotenv";
config({ path: ".env.local" });
import { readFileSync } from "node:fs";
(async () => {
  const { db } = await import("../src/db/client");
  const { sql } = await import("drizzle-orm");
  const file = readFileSync("drizzle/0014_volatile_thaddeus_ross.sql", "utf8");
  for (const stmt of file.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
    console.log("→", stmt.slice(0, 80));
    await db.execute(sql.raw(stmt));
  }
  // Seed the three canonical roles so existing staff rows keep working.
  await db.execute(sql.raw(
    "INSERT INTO private.staff_roles (name) VALUES ('owner'), ('admin'), ('staff') ON CONFLICT (name) DO NOTHING"
  ));
  console.log("done");
})();
