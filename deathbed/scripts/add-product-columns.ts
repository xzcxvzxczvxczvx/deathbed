import { config } from "dotenv";
config({ path: ".env.local" });
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL!);

async function main() {
  await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS original_price numeric(10, 2)`;
  await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS steam_app_id integer`;
  console.log("✓ columns ensured: original_price, steam_app_id");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
