// Baked fake data for the sandboxed replica gallery. Keyed by SQL table name.
// Only categories + products are populated (enough for the storefront to render);
// everything else defaults to empty. No real data, no real backend.

const now = new Date();

const cat = (id: string, name: string, sortOrder: number, color: string) => ({
  id, name, sortOrder, color, createdAt: now,
});

const prod = (
  id: string, name: string, price: string, categoryId: string,
  extra: Partial<Record<string, unknown>> = {},
) => {
  const p = {
    id, name, description: null as string | null, price,
    originalPrice: null as string | null, currency: "USD", categoryId,
    imageUrl: null as string | null, steamAppId: null as number | null,
    inStock: true, sortOrder: 0, durationTag: null as string | null,
    instructions: null as string | null, createdAt: now, ...extra,
  };
  // Match the live site exactly: resolve a brand/cover image when none given.
  if (p.imageUrl == null) p.imageUrl = imageFor(p) ?? null;
  return p;
};

// Match the live site's image source exactly (see scripts/seed-shop.ts):
// Steam header.jpg on the fastly store-item host.
const steam = (appId: number) =>
  `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;

// --- brand/cover image resolution, copied from scripts/seed-shop.ts so the
//     replica shows the same product art the live site does. ---
const iconify = (set: string, name: string) =>
  `https://api.iconify.design/${set}/${name}.svg?color=%23FFFFFF`;
const brandLogo = (slug: string) => iconify("simple-icons", slug);
const COVER_OVERRIDES: Record<string, string> = {
  "nba-2k26": "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/3472040/library_hero.jpg",
  "marvel-rivals-rank-boost": "/logos/marvel-rivals.svg",
  "canva-pro": "/logos/canva.svg",
};
const SUB_LOGOS: Record<string, string> = {
  "adobe-creative-cloud": brandLogo("adobecreativecloud"),
  "amazon-prime-6mo": brandLogo("amazonprime"),
  "apple-tv-music": brandLogo("appletv"),
  "canva-pro-12mo": brandLogo("canva"),
  "capcut-pro-12mo": iconify("arcticons", "capcut"),
  "chatgpt-codex-1mo": brandLogo("openai"),
  "chatgpt-codex-12mo": brandLogo("openai"),
  "crunchyroll-12mo": brandLogo("crunchyroll"),
  "disney-plus-12mo": iconify("streamline-logos", "disney-plus-logo"),
  "duolingo-12mo": brandLogo("duolingo"),
  "espn-plus": iconify("arcticons", "espn"),
  "gemini-pro-2tb": brandLogo("googlegemini"),
  "hbo-max-12mo": brandLogo("max"),
  "ms-office-365": brandLogo("microsoftoffice"),
  "netflix-1mo": brandLogo("netflix"), "netflix-3mo": brandLogo("netflix"),
  "netflix-6mo": brandLogo("netflix"), "netflix-12mo": brandLogo("netflix"),
  "nordvpn": brandLogo("nordvpn"),
  "playstation-plus-12mo": brandLogo("playstation"),
  "spotify-1mo": brandLogo("spotify"), "spotify-2mo": brandLogo("spotify"),
  "spotify-3mo": brandLogo("spotify"), "spotify-12mo": brandLogo("spotify"),
  "xbox-game-pass-12mo": brandLogo("xbox"),
  "youtube-premium-1mo": brandLogo("youtube"), "youtube-premium-3mo": brandLogo("youtube"),
  "youtube-premium-12mo": brandLogo("youtube"),
  "minecraft-full": brandLogo("minecraft"),
  "random-steam-account": brandLogo("steam"),
};
const NITRO_LOGO = brandLogo("discord");
function imageFor(p: { id: string; categoryId: string; steamAppId: number | null }): string | undefined {
  if (COVER_OVERRIDES[p.id]) return COVER_OVERRIDES[p.id];
  if (p.steamAppId) return steam(p.steamAppId);
  if (SUB_LOGOS[p.id]) return SUB_LOGOS[p.id];
  if (p.categoryId === "discord-nitro") return NITRO_LOGO;
  if (p.categoryId === "server-boosts") return "/logos/deathbed-art.svg";
  if (p.id === "valorant-rank-boost") return brandLogo("valorant");
  if (p.id === "marvel-rivals-rank-boost") return brandLogo("marvel");
  return undefined;
}

export const MOCK_FIXTURES: Record<string, Record<string, unknown>[]> = {
  categories: [
    cat("discord-nitro", "Discord Nitro", 1, "#5865f2"),
    cat("server-boosts", "Server Boosts", 2, "#f97316"),
    cat("game-boosting", "Game Boosting", 3, "#ef4444"),
    cat("steam-keys", "Game Keys", 4, "#1b2838"),
    cat("subscriptions", "Subscriptions", 5, "#10b981"),
  ],
  // Full real catalog (from scripts/seed-shop.ts SEED), minus the dev-only
  // `testing` category product (test-checkout). imageUrl is resolved by prod()
  // via imageFor(), matching the live site exactly.
  products: [
    // Discord Nitro
    prod("nitro-1mo", "Discord Nitro · 1 Month", "1.50", "discord-nitro", { description: "1 month of Discord Nitro. Delivered as a gift link instantly.", durationTag: "1mo", sortOrder: 1 }),
    prod("nitro-3mo", "Discord Nitro · 3 Months", "4.00", "discord-nitro", { description: "3 months of Discord Nitro. Delivered as a gift link instantly.", durationTag: "3mo", sortOrder: 2 }),

    // Subscriptions
    prod("adobe-creative-cloud", "Adobe Creative Cloud · Full Access", "21.60", "subscriptions", { description: "Full Adobe Creative Cloud access.", sortOrder: 1 }),
    prod("amazon-prime-6mo", "Amazon Prime · 6 Months", "19.44", "subscriptions", { description: "6 months of Amazon Prime.", sortOrder: 2 }),
    prod("apple-tv-music", "Apple TV+ / Apple Music", "10.80", "subscriptions", { description: "Apple TV+ and Apple Music access.", sortOrder: 3 }),
    prod("canva-pro-12mo", "Canva Pro · 12 Months", "10.80", "subscriptions", { description: "12 months of Canva Pro.", sortOrder: 4 }),
    prod("capcut-pro-12mo", "CapCut Pro · 12 Months", "10.80", "subscriptions", { description: "12 months of CapCut Pro.", sortOrder: 5 }),
    prod("chatgpt-codex-1mo", "ChatGPT Plus & Codex · 1 Month", "12.96", "subscriptions", { description: "1 month of ChatGPT Plus with Codex.", sortOrder: 5 }),
    prod("chatgpt-codex-12mo", "ChatGPT Plus & Codex · 12 Months", "43.20", "subscriptions", { description: "12 months of ChatGPT Plus with Codex.", sortOrder: 6 }),
    prod("crunchyroll-12mo", "Crunchyroll Premium · 12 Months", "8.64", "subscriptions", { description: "12 months of Crunchyroll Premium.", sortOrder: 7 }),
    prod("disney-plus-12mo", "Disney+ · 12 Months", "10.80", "subscriptions", { description: "12 months of Disney+.", sortOrder: 8 }),
    prod("duolingo-12mo", "Duolingo Super · 12 Months", "8.64", "subscriptions", { description: "12 months of Duolingo Super.", sortOrder: 9 }),
    prod("espn-plus", "ESPN+ · Full Access", "10.80", "subscriptions", { description: "ESPN+ full access.", sortOrder: 10 }),
    prod("gemini-pro-2tb", "Gemini Pro + 2TB · Full Access", "21.60", "subscriptions", { description: "Google Gemini Pro with 2TB storage.", sortOrder: 11 }),
    prod("hbo-max-12mo", "HBO Max · 12 Months", "12.96", "subscriptions", { description: "12 months of HBO Max.", sortOrder: 12 }),
    prod("ms-office-365", "Microsoft Office 365", "21.60", "subscriptions", { description: "Microsoft Office 365 access.", sortOrder: 13 }),
    prod("netflix-1mo", "Netflix · 1 Month", "6.48", "subscriptions", { description: "1 month of Netflix.", sortOrder: 14 }),
    prod("netflix-3mo", "Netflix · 3 Months", "10.80", "subscriptions", { description: "3 months of Netflix.", sortOrder: 15 }),
    prod("netflix-6mo", "Netflix · 6 Months", "12.96", "subscriptions", { description: "6 months of Netflix.", sortOrder: 16 }),
    prod("netflix-12mo", "Netflix · 12 Months", "15.12", "subscriptions", { description: "12 months of Netflix.", sortOrder: 17 }),
    prod("nordvpn", "NordVPN · Full Access", "10.80", "subscriptions", { description: "NordVPN full access.", sortOrder: 18 }),
    prod("playstation-plus-12mo", "PlayStation Plus · 12 Months", "10.80", "subscriptions", { description: "12 months of PlayStation Plus.", sortOrder: 19 }),
    prod("spotify-1mo", "Spotify Premium Individual · 1 Month", "8.64", "subscriptions", { description: "1 month of Spotify Premium Individual.", sortOrder: 20 }),
    prod("spotify-2mo", "Spotify Premium Individual · 2 Months", "10.80", "subscriptions", { description: "2 months of Spotify Premium Individual.", sortOrder: 21 }),
    prod("spotify-3mo", "Spotify Premium Individual · 3 Months", "12.96", "subscriptions", { description: "3 months of Spotify Premium Individual.", sortOrder: 22 }),
    prod("spotify-12mo", "Spotify Premium Individual · 12 Months", "15.12", "subscriptions", { description: "12 months of Spotify Premium Individual.", sortOrder: 23 }),
    prod("xbox-game-pass-12mo", "Xbox Game Pass Ultimate · 12 Months", "10.80", "subscriptions", { description: "12 months of Xbox Game Pass Ultimate.", sortOrder: 24 }),
    prod("youtube-premium-1mo", "YouTube Premium · 1 Month", "8.64", "subscriptions", { description: "1 month of YouTube Premium.", sortOrder: 25 }),
    prod("youtube-premium-3mo", "YouTube Premium · 3 Months", "12.96", "subscriptions", { description: "3 months of YouTube Premium.", sortOrder: 26 }),
    prod("youtube-premium-12mo", "YouTube Premium · 12 Months", "25.92", "subscriptions", { description: "12 months of YouTube Premium.", sortOrder: 27 }),

    // Server Boosts
    prod("boost-1m-6x", "6x Server Boosts", "3.38", "server-boosts", { description: "1 month · 6 boosts.", durationTag: "1mo", sortOrder: 1 }),
    prod("boost-1m-8x", "8x Server Boosts", "4.50", "server-boosts", { description: "1 month · 8 boosts.", durationTag: "1mo", sortOrder: 2 }),
    prod("boost-1m-14x", "14x Server Boosts", "7.88", "server-boosts", { description: "1 month · 14 boosts.", durationTag: "1mo", sortOrder: 3 }),
    prod("boost-1m-20x", "20x Server Boosts", "11.25", "server-boosts", { description: "1 month · 20 boosts.", durationTag: "1mo", sortOrder: 4 }),
    prod("boost-3m-6x", "6x Server Boosts", "11.25", "server-boosts", { description: "3 months · 6 boosts.", durationTag: "3mo", sortOrder: 5 }),
    prod("boost-3m-8x", "8x Server Boosts", "15.00", "server-boosts", { description: "3 months · 8 boosts.", durationTag: "3mo", sortOrder: 6 }),
    prod("boost-3m-14x", "14x Server Boosts", "26.25", "server-boosts", { description: "3 months · 14 boosts.", durationTag: "3mo", sortOrder: 7 }),
    prod("boost-3m-20x", "20x Server Boosts", "37.50", "server-boosts", { description: "3 months · 20 boosts.", durationTag: "3mo", sortOrder: 8 }),

    // Game Boosting
    prod("valorant-rank-boost", "Valorant Rank Boost", "6.00", "game-boosting", { description: "Pick your current and target rank. Solo or Duo. Live streaming, balanced performance, and express priority add-ons available.", sortOrder: 1 }),
    prod("marvel-rivals-rank-boost", "Marvel Rivals Rank Boost", "5.00", "game-boosting", { description: "Pick your current and target rank — total is calculated automatically.", sortOrder: 2 }),

    // Game Keys
    prod("minecraft-full", "Minecraft · Full Access", "12.96", "steam-keys", { description: "Minecraft full access account.", sortOrder: 0 }),
    prod("random-steam-account", "Random Steam Game Account", "6.48", "steam-keys", { description: "Steam account loaded with a random game.", sortOrder: 0 }),
    prod("mk11-ultimate", "Mortal Kombat 11 Ultimate", "25.00", "steam-keys", { originalPrice: "69.78", steamAppId: 976310, sortOrder: 1 }),
    prod("hitman-absolution", "Hitman: Absolution", "10.00", "steam-keys", { originalPrice: "20.00", steamAppId: 203140, sortOrder: 2 }),
    prod("human-fall-flat", "Human Fall Flat", "10.00", "steam-keys", { originalPrice: "20.00", steamAppId: 477160, sortOrder: 3 }),
    prod("arc-raiders", "Arc Raiders", "30.00", "steam-keys", { originalPrice: "40.00", steamAppId: 1808500, sortOrder: 4 }),
    prod("clair-obscur-expedition-33", "Clair Obscur: Expedition 33", "30.00", "steam-keys", { originalPrice: "60.00", steamAppId: 1903340, sortOrder: 5 }),
    prod("space-marine-2", "Warhammer 40,000: Space Marine 2", "30.00", "steam-keys", { originalPrice: "60.00", steamAppId: 2183900, sortOrder: 6 }),
    prod("nba-2k26", "NBA 2K26", "25.00", "steam-keys", { originalPrice: "70.00", steamAppId: 3472040, sortOrder: 7 }),
    prod("outlast-trials", "The Outlast Trials", "20.00", "steam-keys", { originalPrice: "40.00", steamAppId: 1304930, sortOrder: 8 }),
    prod("spider-man-remastered", "Marvel's Spider-Man Remastered", "35.00", "steam-keys", { originalPrice: "60.00", steamAppId: 1817070, sortOrder: 9 }),
    prod("mk11", "Mortal Kombat 11", "15.00", "steam-keys", { originalPrice: "50.00", steamAppId: 976310, sortOrder: 10 }),
    prod("god-of-war", "God of War", "25.00", "steam-keys", { originalPrice: "50.00", steamAppId: 1593500, sortOrder: 11 }),
    prod("dark-souls-remastered", "Dark Souls: Remastered", "25.00", "steam-keys", { originalPrice: "40.00", steamAppId: 570940, sortOrder: 12 }),
    prod("detroit-become-human", "Detroit: Become Human", "15.00", "steam-keys", { originalPrice: "40.00", steamAppId: 1222140, sortOrder: 13 }),
    prod("ultrakill", "ULTRAKILL", "15.00", "steam-keys", { originalPrice: "25.00", steamAppId: 1229490, sortOrder: 14 }),
    prod("dark-souls-3", "Dark Souls 3", "30.00", "steam-keys", { originalPrice: "60.00", steamAppId: 374320, sortOrder: 15 }),
    prod("last-of-us-part-1", "The Last of Us Part I", "35.00", "steam-keys", { originalPrice: "60.00", steamAppId: 1888930, sortOrder: 16 }),
    prod("spider-man-miles-morales", "Marvel's Spider-Man: Miles Morales", "25.00", "steam-keys", { originalPrice: "48.00", steamAppId: 1817190, sortOrder: 17 }),
  ],
};
