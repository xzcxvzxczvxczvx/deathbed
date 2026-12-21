import { config } from "dotenv";
config({ path: ".env.local" });
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

(async () => {
  const { db } = await import("../src/db/client");
  const { sql } = await import("drizzle-orm");
  const file = readFileSync("drizzle/0009_faithful_spiral.sql", "utf8");
  const statements = file.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    console.log("→", stmt.slice(0, 80));
    await db.execute(sql.raw(stmt));
  }
  const hash = createHash("sha256").update(file).digest("hex");
  await db.execute(sql`CREATE SCHEMA IF NOT EXISTS drizzle`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`);
  const ex = await db.execute(sql`SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = ${hash} LIMIT 1`);
  const rows = (ex as { rows?: unknown[] }).rows ?? ex;
  if (!Array.isArray(rows) || rows.length === 0) {
    await db.execute(sql`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES (${hash}, ${Date.now()})`);
  }
  console.log("done");
})();
