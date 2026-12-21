// Baked fake data for the sandboxed replica gallery. Keyed by SQL table name.
// No real data, no real backend. Everything here is invented.

const now = new Date();
const ago = (h: number) => new Date(now.getTime() - h * 3600_000);

const categories = [
  { id: "discord-nitro", name: "Discord Nitro", sortOrder: 1, color: "#5865f2", createdAt: now },
  { id: "game-boosting", name: "Game Boosting", sortOrder: 3, color: "#ef4444", createdAt: now },
  { id: "steam-keys", name: "Game Keys", sortOrder: 4, color: "#1b2838", createdAt: now },
  { id: "subscriptions", name: "Subscriptions", sortOrder: 5, color: "#10b981", createdAt: now },
];

const prod = (id: string, name: string, price: string, categoryId: string, instructions: string | null = null) => ({
  id, name, description: null, price, originalPrice: null, currency: "USD", categoryId,
  imageUrl: null, steamAppId: null, inStock: true, sortOrder: 0, durationTag: null, instructions, createdAt: now,
});

const products = [
  prod("nitro-12mo", "Discord Nitro · 12 Months", "64.80", "discord-nitro", "Redeem at discord.com/gift/{code}"),
  prod("nitro-1mo", "Discord Nitro · 1 Month", "6.48", "discord-nitro", "Redeem at discord.com/gift/{code}"),
  prod("valorant-rank-boost", "Valorant Rank Boost", "6.00", "game-boosting", null),
  prod("mk11-ultimate", "Mortal Kombat 11 Ultimate", "25.00", "steam-keys", "Activate the key in Steam."),
  prod("netflix-3mo", "Netflix · 3 Months", "10.80", "subscriptions", "Login details delivered here."),
];

const mkOrder = (id: string, handle: string, productId: string, productName: string, amount: string, status: string, paymentStatus: string, fulfillmentStatus: string, hrsAgo: number, payCurrency: string) => ({
  id, customerEmail: handle, productId, productName, amount, currency: "USD", status,
  paymentMethod: "nowpayments", paymentId: "np_" + id.slice(-6), payCurrency, payAmount: null, cryptoTx: null,
  deliverable: null, notes: null, paymentStatus, fulfillmentStatus, fulfillmentEvents: [], couponCode: null,
  discountApplied: null, affiliateId: null, createdAt: ago(hrsAgo), paidAt: ago(hrsAgo), deliveredAt: null,
});

const orders = [
  mkOrder("ord-000000000001", "buyer1", "nitro-12mo", "Discord Nitro · 12 Months", "64.80", "paid", "confirmed", "processing", 2, "btc"),
  mkOrder("ord-000000000002", "gamer99", "valorant-rank-boost", "Valorant Rank Boost", "42.00", "paid", "confirmed", "awaiting_stock", 5, "usdttrc20"),
  mkOrder("ord-000000000003", "mkfan", "mk11-ultimate", "Mortal Kombat 11 Ultimate", "25.00", "paid", "confirmed", "fulfilled", 26, "ltc"),
  mkOrder("ord-000000000005", "nitrofan", "nitro-1mo", "Discord Nitro · 1 Month", "6.48", "paid", "confirmed", "processing", 8, "sol"),
];

const line = (id: string, orderId: string, productId: string, productName: string, unitPrice: string, extra: Record<string, unknown> = {}) => ({
  id, orderId, productId, productName, quantity: 1, unitPrice, deliverables: [],
  fulfillmentStatus: "processing", boostFrom: null, boostTo: null, boostMode: null, boostAddons: null, createdAt: now, ...extra,
});

const order_lines = [
  line("ln-1", "ord-000000000001", "nitro-12mo", "Discord Nitro · 12 Months", "64.80"),
  line("ln-2", "ord-000000000002", "valorant-rank-boost", "Valorant Rank Boost", "42.00", { boostFrom: "Gold 2", boostTo: "Platinum 3", boostMode: "solo" }),
  line("ln-3", "ord-000000000003", "mk11-ultimate", "Mortal Kombat 11 Ultimate", "25.00"),
  line("ln-4", "ord-000000000005", "nitro-1mo", "Discord Nitro · 1 Month", "6.48"),
];

const reviews = [
  { id: "rev-1", productId: "nitro-12mo", product: "Discord Nitro · 12 Months", stars: 5, body: "Instant delivery, worked perfectly.", customerEmail: null, approved: true, createdAt: ago(50) },
  { id: "rev-2", productId: "valorant-rank-boost", product: "Valorant Rank Boost", stars: 5, body: "Got to Plat in two days.", customerEmail: null, approved: true, createdAt: ago(120) },
  { id: "rev-3", productId: "mk11-ultimate", product: "Mortal Kombat 11 Ultimate", stars: 4, body: "Key activated fine.", customerEmail: null, approved: false, createdAt: ago(10) },
];

const staff_accounts = [
  { id: "stf-sandbox", name: "Alex (fulfillment)", role: "staff", accountNumberHash: "scrypt$16384$x$y", prefix: "5678", active: true, notes: null, lastSeenAt: ago(1), payoutAddr: null, payoutChain: null, payModel: "fixed", payRateUsd: "800.00", payScheduleKind: "biweekly", payScheduleAnchor: 5, lastPaidAt: ago(300), createdAt: ago(900) },
];

export const MOCK_FIXTURES: Record<string, Record<string, unknown>[]> = {
  categories, products, orders, order_lines, reviews, staff_accounts,
};
