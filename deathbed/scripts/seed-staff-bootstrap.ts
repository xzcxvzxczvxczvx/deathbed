// Creates the first staff account (owner role). Prints the plaintext
// 16-digit number ONCE — copy it before the script exits, because the
// DB only stores the hash. Idempotent: if a staff with name "Owner"
// already exists, prints "exists" and quits without changes.
import { config } from "dotenv";
config({ path: ".env.local" });
import { randomBytes, randomInt, scryptSync } from "node:crypto";

function pepper(): string {
  const p = process.env.STAFF_ACCOUNT_PEPPER;
  if (!p || p.length < 16) {
    throw new Error("STAFF_ACCOUNT_PEPPER env var missing or too short (>= 16 chars). Set it in .env.local first.");
  }
  return p;
}
function generateAccountNumber(): string {
  let out = "";
  for (let i = 0; i < 16; i++) out += randomInt(0, 10);
  return out;
}
function formatAccountNumber(n: string): string {
  return n.match(/.{1,4}/g)?.join(" ") ?? n;
}
function hashAccountNumber(n: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(`${pepper()}:${n}`, salt, 64, { N: 16384 });
  return `scrypt$16384$${salt.toString("base64")}$${key.toString("base64")}`;
}

(async () => {
  const { db } = await import("../src/db/client");
  const { staffAccounts } = await import("../src/db/schema");
  const { eq } = await import("drizzle-orm");

  const name = process.argv[2] ?? "Owner";

  const [existing] = await db.select().from(staffAccounts).where(eq(staffAccounts.name, name)).limit(1);
  if (existing) {
    console.log(`Staff "${name}" already exists (id: ${existing.id.slice(0, 8)}, ···· ${existing.prefix}). Use the admin UI to Regenerate if you need a fresh number.`);
    process.exit(0);
  }

  const number = generateAccountNumber();
  const [row] = await db.insert(staffAccounts).values({
    name,
    role: "owner",
    accountNumberHash: hashAccountNumber(number),
    prefix: number.slice(-4),
    notes: "Bootstrap account created by seed-staff-bootstrap.ts",
  }).returning();

  console.log("");
  console.log("───────────────────────────────────────────────────────");
  console.log(` Bootstrapped staff: ${row.name} (${row.role})`);
  console.log(` id:     ${row.id}`);
  console.log(` number: ${formatAccountNumber(number)}`);
  console.log("───────────────────────────────────────────────────────");
  console.log("  Copy this number NOW. It will not be shown again.");
  console.log("  Use it at the staff modal in admin or /work.");
  console.log("───────────────────────────────────────────────────────");
  console.log("");
  process.exit(0);
})();
