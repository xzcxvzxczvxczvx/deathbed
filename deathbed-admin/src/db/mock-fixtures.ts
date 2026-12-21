// Baked fake data for the sandboxed replica gallery. Keyed by SQL table name.
// No real data, no real backend. Everything here is invented.

const now = new Date();
const ago = (h: number) => new Date(now.getTime() - h * 3600_000);

const categories = [
  { id: "discord-nitro", name: "Discord Nitro", sortOrder: 1, color: "#5865f2", createdAt: now },
  { id: "server-boosts", name: "Server Boosts", sortOrder: 2, color: "#f97316", createdAt: now },
  { id: "game-boosting", name: "Game Boosting", sortOrder: 3, color: "#ef4444", createdAt: now },
  { id: "steam-keys", name: "Game Keys", sortOrder: 4, color: "#1b2838", createdAt: now },
  { id: "subscriptions", name: "Subscriptions", sortOrder: 5, color: "#10b981", createdAt: now },
];

const prod = (id: string, name: string, price: string, categoryId: string, instructions: string | null = null) => ({
  id, name, description: null, price, originalPrice: null, currency: "USD", categoryId,
  imageUrl: null, steamAppId: null, inStock: true, sortOrder: 0, durationTag: null, instructions, createdAt: now,
});

const products = [
  prod("nitro-1mo", "Discord Nitro · 1 Month", "6.48", "discord-nitro", "Redeem at discord.com/gift/{code}"),
  prod("nitro-12mo", "Discord Nitro · 12 Months", "64.80", "discord-nitro", "Redeem at discord.com/gift/{code}"),
  prod("boost-1m-14x", "14x Server Boosts", "7.88", "server-boosts", "Invite the delivery bot to your server."),
  prod("valorant-rank-boost", "Valorant Rank Boost", "6.00", "game-boosting", null),
  prod("mk11-ultimate", "Mortal Kombat 11 Ultimate", "25.00", "steam-keys", "Activate the key in Steam > Games > Activate."),
  prod("netflix-3mo", "Netflix · 3 Months", "10.80", "subscriptions", "Login details delivered on this page."),
  prod("spotify-3mo", "Spotify Premium · 3 Months", "12.96", "subscriptions", null),
];

const affiliates = [
  { id: "aff-1000-0000-0000-000000000001", name: "Kaito Streams", email: null, payoutAddr: "TXn8f3...9kQ2", payoutChain: "usdt-trc20", staffAccountId: null, commissionPct: "12.00", notes: "YT creator", createdAt: ago(720) },
  { id: "aff-1000-0000-0000-000000000002", name: "Luna Plays", email: null, payoutAddr: "0x9Ab...4f21", payoutChain: "usdt-erc20", staffAccountId: null, commissionPct: "10.00", notes: null, createdAt: ago(400) },
];

const mkOrder = (id: string, handle: string, productId: string, productName: string, amount: string, status: string, paymentStatus: string, fulfillmentStatus: string, hrsAgo: number, payCurrency: string) => ({
  id, customerEmail: handle, productId, productName, amount, currency: "USD", status,
  paymentMethod: "nowpayments", paymentId: "np_" + id.slice(-6), payCurrency, payAmount: null, cryptoTx: null,
  deliverable: null, notes: null, paymentStatus, fulfillmentStatus, fulfillmentEvents: [], couponCode: null,
  discountApplied: null, affiliateId: null, createdAt: ago(hrsAgo), paidAt: ago(hrsAgo), deliveredAt: null,
});

const orders = [
  mkOrder("ord-0000-0000-0000-000000000001", "buyer1", "nitro-12mo", "Discord Nitro · 12 Months", "64.80", "paid", "confirmed", "processing", 2, "btc"),
  mkOrder("ord-0000-0000-0000-000000000002", "gamer99", "valorant-rank-boost", "Valorant Rank Boost", "42.00", "paid", "confirmed", "awaiting_stock", 5, "usdttrc20"),
  mkOrder("ord-0000-0000-0000-000000000003", "mkfan", "mk11-ultimate", "Mortal Kombat 11 Ultimate", "25.00", "paid", "confirmed", "fulfilled", 26, "ltc"),
  mkOrder("ord-0000-0000-0000-000000000004", "subguy", "netflix-3mo", "Netflix · 3 Months", "10.80", "pending", "waiting", "awaiting_payment", 1, "eth"),
  mkOrder("ord-0000-0000-0000-000000000005", "nitrofan", "nitro-1mo", "Discord Nitro · 1 Month", "6.48", "paid", "confirmed", "processing", 8, "sol"),
];

const line = (id: string, orderId: string, productId: string, productName: string, unitPrice: string) => ({
  id, orderId, productId, productName, quantity: 1, unitPrice, deliverables: [],
  fulfillmentStatus: "processing", boostFrom: null, boostTo: null, boostMode: null, boostAddons: null, createdAt: now,
});

const orderLines = [
  line("ln-1", "ord-0000-0000-0000-000000000001", "nitro-12mo", "Discord Nitro · 12 Months", "64.80"),
  { ...line("ln-2", "ord-0000-0000-0000-000000000002", "valorant-rank-boost", "Valorant Rank Boost", "42.00"), boostFrom: "Gold 2", boostTo: "Platinum 3", boostMode: "solo" },
  line("ln-3", "ord-0000-0000-0000-000000000003", "mk11-ultimate", "Mortal Kombat 11 Ultimate", "25.00"),
  line("ln-4", "ord-0000-0000-0000-000000000005", "nitro-1mo", "Discord Nitro · 1 Month", "6.48"),
];

const coupons = [
  { id: "cpn-0000-0000-0000-000000000001", code: "KAITO10", discountType: "percent", discountValue: "10.00", affiliateId: affiliates[0].id, commissionPctOverride: null, maxRedemptions: null, redeemedCount: 34, minSubtotal: null, active: true, expiresAt: null, notes: null, createdAt: ago(700) },
  { id: "cpn-0000-0000-0000-000000000002", code: "WELCOME5", discountType: "fixed", discountValue: "5.00", affiliateId: null, commissionPctOverride: null, maxRedemptions: 500, redeemedCount: 118, minSubtotal: "20.00", active: true, expiresAt: null, notes: "Site-wide welcome", createdAt: ago(1200) },
];

const payouts = [
  { id: "pay-0000-0000-0000-000000000001", affiliateId: affiliates[0].id, staffAccountId: null, chain: "usdt-trc20", asset: "USDT", destinationAddr: "TXn8f3...9kQ2", amountUsd: "146.20", amountNative: "146.20", method: "turnkey", status: "confirmed", turnkeyActivityId: null, txHash: "0xabc...123", failureReason: null, createdAt: ago(168), sentAt: ago(167), confirmedAt: ago(166) },
  { id: "pay-0000-0000-0000-000000000002", affiliateId: affiliates[1].id, staffAccountId: null, chain: "usdt-erc20", asset: "USDT", destinationAddr: "0x9Ab...4f21", amountUsd: "88.00", amountNative: "88.00", method: "turnkey", status: "pending", turnkeyActivityId: null, txHash: null, failureReason: null, createdAt: ago(20), sentAt: null, confirmedAt: null },
];

const reviews = [
  { id: "rev-1", productId: "nitro-12mo", product: "Discord Nitro · 12 Months", stars: 5, body: "Instant delivery, worked perfectly.", customerEmail: null, approved: true, createdAt: ago(50) },
  { id: "rev-2", productId: "valorant-rank-boost", product: "Valorant Rank Boost", stars: 5, body: "Got to Plat in two days. Great comms.", customerEmail: null, approved: true, createdAt: ago(120) },
  { id: "rev-3", productId: "mk11-ultimate", product: "Mortal Kombat 11 Ultimate", stars: 4, body: "Key activated fine, slight wait.", customerEmail: null, approved: false, createdAt: ago(10) },
];

const staff_accounts = [
  { id: "stf-0000-0000-0000-000000000001", name: "Owner", role: "admin", accountNumberHash: "scrypt$16384$x$y", prefix: "1234", active: true, notes: null, lastSeenAt: ago(1), payoutAddr: null, payoutChain: null, payModel: "none", payRateUsd: null, payScheduleKind: null, payScheduleAnchor: null, lastPaidAt: null, createdAt: ago(2000) },
  { id: "stf-0000-0000-0000-000000000002", name: "Alex (fulfillment)", role: "staff", accountNumberHash: "scrypt$16384$x$y", prefix: "5678", active: true, notes: null, lastSeenAt: ago(3), payoutAddr: "0x11..ee", payoutChain: "usdt-erc20", payModel: "fixed", payRateUsd: "800.00", payScheduleKind: "biweekly", payScheduleAnchor: 5, lastPaidAt: ago(300), createdAt: ago(900) },
];

const staff_roles = [
  { id: "role-1", name: "admin", permissionLevel: "admin", notes: "Full access", createdAt: ago(2000) },
  { id: "role-2", name: "staff", permissionLevel: "staff", notes: "Work panel only", createdAt: ago(2000) },
  { id: "role-3", name: "affiliate", permissionLevel: "affiliate", notes: "Affiliate panel only", createdAt: ago(2000) },
];

export const MOCK_FIXTURES: Record<string, Record<string, unknown>[]> = {
  categories, products, affiliates, orders, order_lines: orderLines, coupons, payouts, reviews,
  staff_accounts, staff_roles,
};
