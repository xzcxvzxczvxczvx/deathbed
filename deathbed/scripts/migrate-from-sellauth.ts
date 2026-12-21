import { config } from "dotenv";
config({ path: ".env.local" });

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { categories, products } from "../src/db/schema";

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

const SELLAUTH_API = "https://api-internal-3.sellauth.com/v1";
const SHOP_ID = 238357;
const API_KEY = process.env.SELLAUTH_API_KEY || "";

const h = { Authorization: `Bearer ${API_KEY}`, Accept: "application/json" };

// SellAuth category id -> our slug + display data
const CATEGORY_MAP: Record<number, { id: string; name: string; sortOrder: number; color: string }> = {
  12289: { id: "discord-nitro",    name: "Discord Nitro",    sortOrder: 1, color: "#5865f2" },
  12290: { id: "server-boosts",    name: "Server Boosts",    sortOrder: 2, color: "#f97316" },
  12291: { id: "discord-accounts", name: "Discord Accounts", sortOrder: 3, color: "#8b5cf6" },
  12292: { id: "telegram-premium", name: "Telegram Premium", sortOrder: 4, color: "#0088cc" },
  12293: { id: "telegram-stars",   name: "Telegram Stars",   sortOrder: 5, color: "#fbbf24" },
  12294: { id: "subscriptions",    name: "Subscriptions",    sortOrder: 6, color: "#10b981" },
};

function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function detectDuration(name: string): "1mo" | "3mo" | null {
  if (/3\s*months?/i.test(name)) return "3mo";
  if (/1\s*month/i.test(name) && !/months?/i.test(name)) return "1mo";
  return null;
}

async function main() {
  // 1. Seed categories
  console.log("Seeding categories...");
  for (const cat of Object.values(CATEGORY_MAP)) {
    await db
      .insert(categories)
      .values(cat)
      .onConflictDoUpdate({ target: categories.id, set: cat });
  }
  console.log(`✓ ${Object.keys(CATEGORY_MAP).length} categories seeded`);

  // 2. Fetch all products from SellAuth (paginated)
  const all: any[] = [];
  let next: string | null = `${SELLAUTH_API}/shops/${SHOP_ID}/products?per_page=100`;
  while (next) {
    const r = await fetch(next, { headers: h });
    if (!r.ok) throw new Error(`SellAuth GET failed: ${r.status}`);
    const json = await r.json();
    all.push(...(json.data || []));
    next = json.next_page_url;
  }
  console.log(`Pulled ${all.length} products from SellAuth`);

  // 3. Insert into Neon
  let ok = 0;
  let skipped = 0;
  for (const p of all) {
    const catSlug = p.category_id ? CATEGORY_MAP[p.category_id]?.id : null;
    if (!catSlug) { skipped++; continue; }

    // Price comes from first variant
    let price = "0";
    if (p.variants && p.variants.length > 0) {
      price = String(p.variants[0].price ?? "0");
    } else {
      // Re-fetch the single product if list excluded variants
      const single = await fetch(`${SELLAUTH_API}/shops/${SHOP_ID}/products/${p.id}`, { headers: h }).then((r) => r.json());
      if (single.variants?.length) price = String(single.variants[0].price ?? "0");
    }

    const slug = slugify(p.name);

    await db
      .insert(products)
      .values({
        id: slug,
        name: p.name,
        description: p.description || null,
        price,
        currency: p.currency || "USD",
        categoryId: catSlug,
        inStock: p.id !== 720631 && p.id !== 720632 && p.id !== 720633, // OOS boosts
        sortOrder: 0,
        durationTag: detectDuration(p.name),
      })
      .onConflictDoUpdate({
        target: products.id,
        set: { name: p.name, price, categoryId: catSlug, durationTag: detectDuration(p.name) },
      });
    ok++;
    console.log(`  [OK] ${p.name} → $${price}`);
  }

  console.log(`\n✓ Migrated ${ok} products (${skipped} skipped)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
