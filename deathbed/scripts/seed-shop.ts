import { config } from "dotenv";
config({ path: ".env.local" });
import { sql as drizzleSql } from "drizzle-orm";
import { categories, products } from "../src/db/schema";
import { db } from "../src/db/client";

// ── CATEGORIES ───────────────────────────────────────────
const CATS = [
  // NOTE: id `steam-keys` is kept stable for DB FK safety; display name is "Game Keys".
  { id: "discord-nitro", name: "Discord Nitro", sortOrder: 1, color: "#5865f2" },
  { id: "server-boosts", name: "Server Boosts", sortOrder: 2, color: "#f97316" },
  { id: "game-boosting", name: "Game Boosting", sortOrder: 3, color: "#ef4444" },
  { id: "steam-keys",    name: "Game Keys",     sortOrder: 4, color: "#1b2838" },
  { id: "subscriptions", name: "Subscriptions", sortOrder: 5, color: "#10b981" },
  // Dev-only — remove before going live. Renders a "Test Checkout Flow" card
  // that simulates the full payment/fulfillment pipeline without real money.
  { id: "testing",       name: "Testing",       sortOrder: 99, color: "#fbbf24" },
];

// ── PRODUCTS ─────────────────────────────────────────────
type Seed = {
  id: string;
  name: string;
  description?: string;
  price: number;
  originalPrice?: number;
  categoryId: string;
  imageUrl?: string;
  steamAppId?: number;
  durationTag?: string;
  sortOrder?: number;
  inStock?: boolean;
  instructions?: string;        // per-product override; otherwise CATEGORY_INSTRUCTIONS is used
};

// Instructions shown on /shop/[id] after fulfillment. Per-category defaults;
// override per-product in the SEED entry if a product needs custom steps.
const CATEGORY_INSTRUCTIONS: Record<string, string> = {
  "discord-nitro":
    "1. Click the gift link below.\n" +
    "2. Sign into the Discord account you want Nitro on.\n" +
    "3. Click \"Accept Gift.\" Nitro activates within 60 seconds.\n\n" +
    "Important: gift links work only once. Do not share this page with anyone.",
  "server-boosts":
    "1. Make sure you've already sent us a Discord invite to your server (we ask for this at checkout).\n" +
    "2. Boosts apply automatically — they typically land on your server within a few minutes of fulfillment.\n" +
    "3. The deliverable below is a confirmation reference. Hold onto it in case you need support.\n\n" +
    "If boosts don't appear within 30 minutes, copy the order number above and ping us.",
  "game-boosting":
    "1. Your assigned booster will contact you on Discord using the account info you submitted at checkout.\n" +
    "2. Stay logged out of the game during their sessions — concurrent logins will pause the boost.\n" +
    "3. Live progress and ETA come from the booster directly.\n\n" +
    "If you haven't heard from a booster within 2 hours, share your order number with support.",
  "steam-keys":
    "1. Open Steam (desktop client).\n" +
    "2. Menu: Games → Activate a Product on Steam…\n" +
    "3. Paste the key below when prompted. The game will appear in your library immediately.\n\n" +
    "Keys are single-use. Save your order number in case Steam fails to redeem the key.",
  "subscriptions":
    "1. Click the redemption link below.\n" +
    "2. Sign into the appropriate account (some services require an existing free account).\n" +
    "3. Confirm the subscription activation.\n\n" +
    "If the link won't redeem, copy your order number above and contact support — we'll re-issue.",
  "testing":
    "Test instructions. These are surfaced once the order reaches the fulfilled state. " +
    "Use the Revert / Advance buttons to verify the block toggles correctly.",
};

const SEED: Seed[] = [
  // ── Testing (dev only) ──
  {
    id: "test-checkout",
    name: "Test Checkout Flow",
    description:
      "Dev-only product. Clicking opens a simulated order with no real payment — use it to verify the status page, SSE updates, and fulfillment transitions.",
    price: 0,
    categoryId: "testing",
    sortOrder: 1,
  },

  // ── Discord Nitro ──
  {
    id: "nitro-1mo",
    name: "Discord Nitro · 1 Month",
    description: "1 month of Discord Nitro. Delivered as a gift link instantly.",
    price: 1.5,
    categoryId: "discord-nitro",
    durationTag: "1mo",
    sortOrder: 1,
  },
  {
    id: "nitro-3mo",
    name: "Discord Nitro · 3 Months",
    description: "3 months of Discord Nitro. Delivered as a gift link instantly.",
    price: 4,
    categoryId: "discord-nitro",
    durationTag: "3mo",
    sortOrder: 2,
  },

  // ── Subscriptions ──
  // Prices: source EUR × 2 (100% upcharge) × 1.08 (EUR→USD).
  { id: "adobe-creative-cloud",   name: "Adobe Creative Cloud · Full Access",     description: "Full Adobe Creative Cloud access.",       price: 21.60, categoryId: "subscriptions", sortOrder: 1 },
  { id: "amazon-prime-6mo",       name: "Amazon Prime · 6 Months",                description: "6 months of Amazon Prime.",               price: 19.44, categoryId: "subscriptions", sortOrder: 2 },
  { id: "apple-tv-music",         name: "Apple TV+ / Apple Music",                description: "Apple TV+ and Apple Music access.",       price: 10.80, categoryId: "subscriptions", sortOrder: 3 },
  { id: "canva-pro-12mo",         name: "Canva Pro · 12 Months",                  description: "12 months of Canva Pro.",                 price: 10.80, categoryId: "subscriptions", sortOrder: 4 },
  { id: "capcut-pro-12mo",        name: "CapCut Pro · 12 Months",                 description: "12 months of CapCut Pro.",                price: 10.80, categoryId: "subscriptions", sortOrder: 5 },
  { id: "chatgpt-codex-1mo",      name: "ChatGPT Plus & Codex · 1 Month",         description: "1 month of ChatGPT Plus with Codex.",     price: 12.96, categoryId: "subscriptions", sortOrder: 5 },
  { id: "chatgpt-codex-12mo",     name: "ChatGPT Plus & Codex · 12 Months",       description: "12 months of ChatGPT Plus with Codex.",   price: 43.20, categoryId: "subscriptions", sortOrder: 6 },
  { id: "crunchyroll-12mo",       name: "Crunchyroll Premium · 12 Months",        description: "12 months of Crunchyroll Premium.",       price: 8.64,  categoryId: "subscriptions", sortOrder: 7 },
  { id: "disney-plus-12mo",       name: "Disney+ · 12 Months",                    description: "12 months of Disney+.",                   price: 10.80, categoryId: "subscriptions", sortOrder: 8 },
  { id: "duolingo-12mo",          name: "Duolingo Super · 12 Months",             description: "12 months of Duolingo Super.",            price: 8.64,  categoryId: "subscriptions", sortOrder: 9 },
  { id: "espn-plus",              name: "ESPN+ · Full Access",                    description: "ESPN+ full access.",                      price: 10.80, categoryId: "subscriptions", sortOrder: 10 },
  { id: "gemini-pro-2tb",         name: "Gemini Pro + 2TB · Full Access",         description: "Google Gemini Pro with 2TB storage.",     price: 21.60, categoryId: "subscriptions", sortOrder: 11 },
  { id: "hbo-max-12mo",           name: "HBO Max · 12 Months",                    description: "12 months of HBO Max.",                   price: 12.96, categoryId: "subscriptions", sortOrder: 12 },
  { id: "ms-office-365",          name: "Microsoft Office 365",                   description: "Microsoft Office 365 access.",            price: 21.60, categoryId: "subscriptions", sortOrder: 13 },
  { id: "netflix-1mo",            name: "Netflix · 1 Month",                      description: "1 month of Netflix.",                     price: 6.48,  categoryId: "subscriptions", sortOrder: 14 },
  { id: "netflix-3mo",            name: "Netflix · 3 Months",                     description: "3 months of Netflix.",                    price: 10.80, categoryId: "subscriptions", sortOrder: 15 },
  { id: "netflix-6mo",            name: "Netflix · 6 Months",                     description: "6 months of Netflix.",                    price: 12.96, categoryId: "subscriptions", sortOrder: 16 },
  { id: "netflix-12mo",           name: "Netflix · 12 Months",                    description: "12 months of Netflix.",                   price: 15.12, categoryId: "subscriptions", sortOrder: 17 },
  { id: "nordvpn",                name: "NordVPN · Full Access",                  description: "NordVPN full access.",                    price: 10.80, categoryId: "subscriptions", sortOrder: 18 },
  { id: "playstation-plus-12mo",  name: "PlayStation Plus · 12 Months",           description: "12 months of PlayStation Plus.",          price: 10.80, categoryId: "subscriptions", sortOrder: 19 },
  { id: "spotify-1mo",            name: "Spotify Premium Individual · 1 Month",   description: "1 month of Spotify Premium Individual.",  price: 8.64,  categoryId: "subscriptions", sortOrder: 20 },
  { id: "spotify-2mo",            name: "Spotify Premium Individual · 2 Months",  description: "2 months of Spotify Premium Individual.", price: 10.80, categoryId: "subscriptions", sortOrder: 21 },
  { id: "spotify-3mo",            name: "Spotify Premium Individual · 3 Months",  description: "3 months of Spotify Premium Individual.", price: 12.96, categoryId: "subscriptions", sortOrder: 22 },
  { id: "spotify-12mo",           name: "Spotify Premium Individual · 12 Months", description: "12 months of Spotify Premium Individual.", price: 15.12, categoryId: "subscriptions", sortOrder: 23 },
  { id: "xbox-game-pass-12mo",    name: "Xbox Game Pass Ultimate · 12 Months",    description: "12 months of Xbox Game Pass Ultimate.",   price: 10.80, categoryId: "subscriptions", sortOrder: 24 },
  { id: "youtube-premium-1mo",    name: "YouTube Premium · 1 Month",              description: "1 month of YouTube Premium.",             price: 8.64,  categoryId: "subscriptions", sortOrder: 25 },
  { id: "youtube-premium-3mo",    name: "YouTube Premium · 3 Months",             description: "3 months of YouTube Premium.",            price: 12.96, categoryId: "subscriptions", sortOrder: 26 },
  { id: "youtube-premium-12mo",   name: "YouTube Premium · 12 Months",            description: "12 months of YouTube Premium.",           price: 25.92, categoryId: "subscriptions", sortOrder: 27 },

  // ── Server Boosts (base prices from curseboost screenshots × 1.25) ──
  // 1-month boosts
  { id: "boost-1m-6x",  name: "6x Server Boosts",  description: "1 month · 6 boosts.",  price: 3.38,  categoryId: "server-boosts", durationTag: "1mo", sortOrder: 1 },
  { id: "boost-1m-8x",  name: "8x Server Boosts",  description: "1 month · 8 boosts.",  price: 4.50,  categoryId: "server-boosts", durationTag: "1mo", sortOrder: 2 },
  { id: "boost-1m-14x", name: "14x Server Boosts", description: "1 month · 14 boosts.", price: 7.88,  categoryId: "server-boosts", durationTag: "1mo", sortOrder: 3 },
  { id: "boost-1m-20x", name: "20x Server Boosts", description: "1 month · 20 boosts.", price: 11.25, categoryId: "server-boosts", durationTag: "1mo", sortOrder: 4 },
  // 3-month boosts
  { id: "boost-3m-6x",  name: "6x Server Boosts",  description: "3 months · 6 boosts.",  price: 11.25, categoryId: "server-boosts", durationTag: "3mo", sortOrder: 5 },
  { id: "boost-3m-8x",  name: "8x Server Boosts",  description: "3 months · 8 boosts.",  price: 15.00, categoryId: "server-boosts", durationTag: "3mo", sortOrder: 6 },
  { id: "boost-3m-14x", name: "14x Server Boosts", description: "3 months · 14 boosts.", price: 26.25, categoryId: "server-boosts", durationTag: "3mo", sortOrder: 7 },
  { id: "boost-3m-20x", name: "20x Server Boosts", description: "3 months · 20 boosts.", price: 37.50, categoryId: "server-boosts", durationTag: "3mo", sortOrder: 8 },

  // ── Game Boosting (calculators) ──
  {
    id: "valorant-rank-boost",
    name: "Valorant Rank Boost",
    description:
      "Pick your current and target rank. Solo or Duo. Live streaming, balanced performance, and express priority add-ons available.",
    price: 6, // floor — calculator computes real total
    categoryId: "game-boosting",
    sortOrder: 1,
  },
  {
    id: "marvel-rivals-rank-boost",
    name: "Marvel Rivals Rank Boost",
    description: "Pick your current and target rank — total is calculated automatically.",
    price: 5,
    categoryId: "game-boosting",
    sortOrder: 2,
  },

  // ── Game Keys (Steam catalog + Minecraft + random account) ──
  {
    id: "minecraft-full",
    name: "Minecraft · Full Access",
    description: "Minecraft full access account.",
    price: 12.96,
    categoryId: "steam-keys",
    sortOrder: 0,
  },
  {
    id: "random-steam-account",
    name: "Random Steam Game Account",
    description: "Steam account loaded with a random game.",
    price: 6.48,
    categoryId: "steam-keys",
    sortOrder: 0,
  },
  {
    id: "mk11-ultimate",
    name: "Mortal Kombat 11 Ultimate",
    price: 25,
    originalPrice: 69.78,
    categoryId: "steam-keys",
    steamAppId: 976310,
    sortOrder: 1,
  },
  {
    id: "hitman-absolution",
    name: "Hitman: Absolution",
    price: 10,
    originalPrice: 20,
    categoryId: "steam-keys",
    steamAppId: 203140,
    sortOrder: 2,
  },
  {
    id: "human-fall-flat",
    name: "Human Fall Flat",
    price: 10,
    originalPrice: 20,
    categoryId: "steam-keys",
    steamAppId: 477160,
    sortOrder: 3,
  },
  {
    id: "arc-raiders",
    name: "Arc Raiders",
    price: 30,
    originalPrice: 40,
    categoryId: "steam-keys",
    steamAppId: 1808500,
    sortOrder: 4,
  },
  {
    id: "clair-obscur-expedition-33",
    name: "Clair Obscur: Expedition 33",
    price: 30,
    originalPrice: 60,
    categoryId: "steam-keys",
    steamAppId: 1903340,
    sortOrder: 5,
  },
  {
    id: "space-marine-2",
    name: "Warhammer 40,000: Space Marine 2",
    price: 30,
    originalPrice: 60,
    categoryId: "steam-keys",
    steamAppId: 2183900,
    sortOrder: 6,
  },
  {
    id: "nba-2k26",
    name: "NBA 2K26",
    price: 25,
    originalPrice: 70,
    categoryId: "steam-keys",
    steamAppId: 3472040,
    sortOrder: 7,
  },
  {
    id: "outlast-trials",
    name: "The Outlast Trials",
    price: 20,
    originalPrice: 40,
    categoryId: "steam-keys",
    steamAppId: 1304930,
    sortOrder: 8,
  },
  {
    id: "spider-man-remastered",
    name: "Marvel's Spider-Man Remastered",
    price: 35,
    originalPrice: 60,
    categoryId: "steam-keys",
    steamAppId: 1817070,
    sortOrder: 9,
  },
  {
    id: "mk11",
    name: "Mortal Kombat 11",
    price: 15,
    originalPrice: 50,
    categoryId: "steam-keys",
    steamAppId: 976310,
    sortOrder: 10,
  },
  {
    id: "god-of-war",
    name: "God of War",
    price: 25,
    originalPrice: 50,
    categoryId: "steam-keys",
    steamAppId: 1593500,
    sortOrder: 11,
  },
  {
    id: "dark-souls-remastered",
    name: "Dark Souls: Remastered",
    price: 25,
    originalPrice: 40,
    categoryId: "steam-keys",
    steamAppId: 570940,
    sortOrder: 12,
  },
  {
    id: "detroit-become-human",
    name: "Detroit: Become Human",
    price: 15,
    originalPrice: 40,
    categoryId: "steam-keys",
    steamAppId: 1222140,
    sortOrder: 13,
  },
  {
    id: "ultrakill",
    name: "ULTRAKILL",
    price: 15,
    originalPrice: 25,
    categoryId: "steam-keys",
    steamAppId: 1229490,
    sortOrder: 14,
  },
  {
    id: "dark-souls-3",
    name: "Dark Souls 3",
    price: 30,
    originalPrice: 60,
    categoryId: "steam-keys",
    steamAppId: 374320,
    sortOrder: 15,
  },
  {
    id: "last-of-us-part-1",
    name: "The Last of Us Part I",
    price: 35,
    originalPrice: 60,
    categoryId: "steam-keys",
    steamAppId: 1888930,
    sortOrder: 16,
  },
  {
    id: "spider-man-miles-morales",
    name: "Marvel's Spider-Man: Miles Morales",
    price: 25,
    originalPrice: 48,
    categoryId: "steam-keys",
    steamAppId: 1817190,
    sortOrder: 17,
  },
];

// ── Image resolution ──────────────────────────────────────
// Steam header image CDN
const steamCover = (appId: number) =>
  `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;
// Some newer apps don't have a header.jpg (e.g. NBA 2K26); they only have
// hashed alt assets. Override with a working path per-product.
const COVER_OVERRIDES: Record<string, string> = {
  "nba-2k26":
    "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/3472040/library_hero.jpg",
  "marvel-rivals-rank-boost": "/logos/marvel-rivals.svg",
  "canva-pro": "/logos/canva.svg",
};
// Iconify CDN — mirrors simpleicons AND has additional sets (arcticons,
// streamline-logos) for brands simpleicons removed over trademark concerns
// (capcut, espn, disney-plus). Color forced to white.
const iconify = (set: string, name: string) =>
  `https://api.iconify.design/${set}/${name}.svg?color=%23FFFFFF`;
// Default helper for the common "simple-icons mirror" case.
const brandLogo = (slug: string) => iconify("simple-icons", slug);

const SUB_LOGOS: Record<string, string> = {
  "adobe-creative-cloud":  brandLogo("adobecreativecloud"),
  "amazon-prime-6mo":      brandLogo("amazonprime"),
  "apple-tv-music":        brandLogo("appletv"),
  "canva-pro-12mo":        brandLogo("canva"),
  "capcut-pro-12mo":       iconify("arcticons", "capcut"),
  "chatgpt-codex-1mo":     brandLogo("openai"),
  "chatgpt-codex-12mo":    brandLogo("openai"),
  "crunchyroll-12mo":      brandLogo("crunchyroll"),
  "disney-plus-12mo":      iconify("streamline-logos", "disney-plus-logo"),
  "duolingo-12mo":         brandLogo("duolingo"),
  "espn-plus":             iconify("arcticons", "espn"),
  "gemini-pro-2tb":        brandLogo("googlegemini"),
  "hbo-max-12mo":          brandLogo("max"),
  "ms-office-365":         brandLogo("microsoftoffice"),
  "netflix-1mo":           brandLogo("netflix"),
  "netflix-3mo":           brandLogo("netflix"),
  "netflix-6mo":           brandLogo("netflix"),
  "netflix-12mo":          brandLogo("netflix"),
  "nordvpn":               brandLogo("nordvpn"),
  "playstation-plus-12mo": brandLogo("playstation"),
  "spotify-1mo":           brandLogo("spotify"),
  "spotify-2mo":           brandLogo("spotify"),
  "spotify-3mo":           brandLogo("spotify"),
  "spotify-12mo":          brandLogo("spotify"),
  "xbox-game-pass-12mo":   brandLogo("xbox"),
  "youtube-premium-1mo":   brandLogo("youtube"),
  "youtube-premium-3mo":   brandLogo("youtube"),
  "youtube-premium-12mo":  brandLogo("youtube"),
  // Game Keys (non-steam-cdn)
  "minecraft-full":        brandLogo("minecraft"),
  "random-steam-account":  brandLogo("steam"),
};
const NITRO_LOGO = brandLogo("discord");

function imageFor(p: Seed): string | undefined {
  if (COVER_OVERRIDES[p.id]) return COVER_OVERRIDES[p.id];
  if (p.steamAppId) return steamCover(p.steamAppId);
  if (SUB_LOGOS[p.id]) return SUB_LOGOS[p.id];
  if (p.categoryId === "discord-nitro") return NITRO_LOGO;
  if (p.categoryId === "server-boosts") return "/logos/deathbed-art.svg";
  if (p.id === "valorant-rank-boost") return brandLogo("valorant");
  if (p.id === "marvel-rivals-rank-boost") return brandLogo("marvel");
  return undefined;
}

async function main() {
  console.log("Seeding categories…");
  // delete categories not in our new set first (the FK from products will be cleaned in step 3)
  const keepCatIds = CATS.map((c) => c.id);
  for (const c of CATS) {
    await db.insert(categories).values(c).onConflictDoUpdate({
      target: categories.id,
      set: { name: c.name, sortOrder: c.sortOrder, color: c.color },
    });
  }

  console.log("Soft-retiring old products (kept for order history)…");
  // Can't DELETE — orders reference them. Mark out-of-stock and detach
  // from category so they don't render in the shop.
  const keepIds = SEED.map((p) => p.id);
  await db.execute(
    drizzleSql`UPDATE products SET in_stock = false, category_id = NULL WHERE id NOT IN ${drizzleSql.raw(`(${keepIds.map((id) => `'${id.replace(/'/g, "''")}'`).join(",")})`)}`,
  );

  console.log("Deleting orphaned categories (no product FKs after detach)…");
  await db.execute(
    drizzleSql`DELETE FROM categories WHERE id NOT IN ${drizzleSql.raw(`(${keepCatIds.map((id) => `'${id}'`).join(",")})`)}`,
  );

  console.log(`Upserting ${SEED.length} products…`);
  for (const p of SEED) {
    const values = {
      id: p.id,
      name: p.name,
      description: p.description ?? null,
      price: p.price.toFixed(2),
      originalPrice: p.originalPrice ? p.originalPrice.toFixed(2) : null,
      currency: "USD",
      categoryId: p.categoryId,
      imageUrl: imageFor(p) ?? null,
      steamAppId: p.steamAppId ?? null,
      inStock: p.inStock ?? true,
      sortOrder: p.sortOrder ?? 0,
      durationTag: p.durationTag ?? null,
      instructions: p.instructions ?? CATEGORY_INSTRUCTIONS[p.categoryId] ?? null,
    };
    await db.insert(products).values(values).onConflictDoUpdate({
      target: products.id,
      set: {
        name: values.name,
        description: values.description,
        price: values.price,
        originalPrice: values.originalPrice,
        currency: values.currency,
        categoryId: values.categoryId,
        imageUrl: values.imageUrl,
        steamAppId: values.steamAppId,
        inStock: values.inStock,
        sortOrder: values.sortOrder,
        durationTag: values.durationTag,
        instructions: values.instructions,
      },
    });
  }

  console.log(`✓ done. ${CATS.length} cats, ${SEED.length} products.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
