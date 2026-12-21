import { pgTable, pgSchema, text, integer, numeric, boolean, timestamp, uuid, pgEnum, jsonb } from "drizzle-orm/pg-core";

// Back-office namespace — anything that should never leak through the
// customer-facing shop sits in `private.*`. Customer apps don't import or
// query these tables; the admin/work apps do.
export const privateSchema = pgSchema("private");

export const orderStatus = pgEnum("order_status", [
  "pending",
  "paid",
  "delivered",
  "refunded",
  "failed",
]);

export const categories = pgTable("categories", {
  id: text("id").primaryKey(),                  // e.g. "discord-nitro"
  name: text("name").notNull(),                 // "Discord Nitro"
  sortOrder: integer("sort_order").notNull().default(0),
  color: text("color"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const products = pgTable("products", {
  id: text("id").primaryKey(),                  // slug e.g. "nitro-1mo"
  name: text("name").notNull(),
  description: text("description"),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  originalPrice: numeric("original_price", { precision: 10, scale: 2 }),
  currency: text("currency").notNull().default("USD"),
  categoryId: text("category_id").references(() => categories.id),
  imageUrl: text("image_url"),
  steamAppId: integer("steam_app_id"),
  inStock: boolean("in_stock").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  durationTag: text("duration_tag"),            // "1mo" | "3mo" | null — for boost subtabs
  instructions: text("instructions"),              // shown on /shop/[id] after fulfillment
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ── Affiliates / Coupons (mirror of the shop schema — same physical tables) ─

export const affiliates = pgTable("affiliates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  payoutAddr: text("payout_addr"),
  payoutChain: text("payout_chain"),                                // 'usdt-trc20' | 'usdt-erc20' | 'btc' | 'ltc' | 'doge' | 'sol' | 'eth' | 'bnb-bsc' | 'tron'
  staffAccountId: uuid("staff_account_id"),                         // FK to private.staff_accounts.id (role='affiliate') — set when affiliate signs into deathbed-affiliate panel
  commissionPct: numeric("commission_pct", { precision: 5, scale: 2 }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Mirror of shop schema. See deathbed/src/db/schema.ts for full commentary.
export const payouts = pgTable("payouts", {
  id: uuid("id").defaultRandom().primaryKey(),
  affiliateId: uuid("affiliate_id").references(() => affiliates.id),
  staffAccountId: uuid("staff_account_id"),
  chain: text("chain").notNull(),
  asset: text("asset").notNull(),
  destinationAddr: text("destination_addr").notNull(),
  amountUsd: numeric("amount_usd", { precision: 10, scale: 2 }).notNull(),
  amountNative: text("amount_native"),
  method: text("method").notNull().default("turnkey"),
  status: text("status").notNull().default("pending"),
  turnkeyActivityId: text("turnkey_activity_id"),
  txHash: text("tx_hash"),
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
});

export const payoutLines = pgTable("payout_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  payoutId: uuid("payout_id").notNull().references(() => payouts.id, { onDelete: "cascade" }),
  redemptionId: uuid("redemption_id").notNull().unique(), // FK to coupon_redemptions.id (declared in shop schema)
  amountUsd: numeric("amount_usd", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const coupons = pgTable("coupons", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  discountType: text("discount_type").notNull(),
  discountValue: numeric("discount_value", { precision: 10, scale: 2 }).notNull(),
  affiliateId: uuid("affiliate_id").references(() => affiliates.id),
  commissionPctOverride: numeric("commission_pct_override", { precision: 5, scale: 2 }),
  maxRedemptions: integer("max_redemptions"),
  redeemedCount: integer("redeemed_count").notNull().default(0),
  minSubtotal: numeric("min_subtotal", { precision: 10, scale: 2 }),
  active: boolean("active").notNull().default(true),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const orders = pgTable("orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  customerEmail: text("customer_email"),
  productId: text("product_id").notNull().references(() => products.id),
  productName: text("product_name").notNull(),     // snapshot in case product later renamed
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("USD"),
  status: orderStatus("status").notNull().default("pending"),
  paymentMethod: text("payment_method"),           // "nowpayments"
  paymentId: text("payment_id"),                   // their invoice id
  payCurrency: text("pay_currency"),               // selected coin, e.g. "btc", "usdttrc20"
  // Crypto-denominated amount NowPayments quoted (e.g. 0.00123456 BTC).
  // numeric with no precision/scale → arbitrary-precision NUMERIC in PG so
  // 18-decimal coins like ETH round-trip without loss.
  payAmount: numeric("pay_amount"),
  cryptoTx: text("crypto_tx"),                     // tx hash if crypto
  deliverable: text("deliverable"),                // gift link / code once delivered
  notes: text("notes"),                            // admin notes
  // Split state machines — payment lifecycle vs fulfillment lifecycle.
  // payment_status: waiting | confirming | confirmed | failed | expired | refunded
  // fulfillment_status: awaiting_payment | processing | awaiting_stock | fulfilled | cancelled
  // Kept as text to avoid enum migration friction; values validated app-side.
  paymentStatus: text("payment_status").notNull().default("waiting"),
  fulfillmentStatus: text("fulfillment_status").notNull().default("awaiting_payment"),
  fulfillmentEvents: jsonb("fulfillment_events").notNull().default([]).$type<Array<{ stage: string; at: string; by?: string }>>(),
  couponCode: text("coupon_code"),
  discountApplied: numeric("discount_applied", { precision: 10, scale: 2 }),
  affiliateId: uuid("affiliate_id").references(() => affiliates.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
});

export const couponRedemptions = pgTable("coupon_redemptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  couponId: uuid("coupon_id").notNull().references(() => coupons.id),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  customerEmail: text("customer_email"),
  discountApplied: numeric("discount_applied", { precision: 10, scale: 2 }).notNull(),
  affiliateId: uuid("affiliate_id").references(() => affiliates.id),
  affiliateCommission: numeric("affiliate_commission", { precision: 10, scale: 2 }),
  confirmed: boolean("confirmed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
});

// Per-line breakdown of what was bought on an order. One order can contain
// multiple lines (cart) or a single line (direct buy). Quantity is first-class
// here so the webhook fulfillment loop can claim N keys per line.
export const orderLines = pgTable("order_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  productId: text("product_id").notNull().references(() => products.id),
  productName: text("product_name").notNull(),   // snapshot
  quantity: integer("quantity").notNull().default(1),
  unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
  deliverables: jsonb("deliverables").notNull().default([]).$type<string[]>(),
  // Per-line fulfillment lets a single multi-item order partially complete.
  fulfillmentStatus: text("fulfillment_status").notNull().default("awaiting_payment"),
  // Boost-specific metadata. Null for non-boost lines. Stored structured so
  // admin queries don't need to parse it out of the order's productName.
  boostFrom: text("boost_from"),                                   // "Iron 1"
  boostTo: text("boost_to"),                                       // "Diamond 2"
  boostMode: text("boost_mode"),                                   // "solo" | "duo"
  boostAddons: jsonb("boost_addons").$type<string[]>(),            // ["live","express"]
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Pool of pre-loaded deliverables per product (license keys, gift links,
// invite codes, etc). Atomic single-row claim on payment-confirmed.
export const productKeys = pgTable("product_keys", {
  id: uuid("id").defaultRandom().primaryKey(),
  productId: text("product_id").notNull().references(() => products.id),
  keyValue: text("key_value").notNull(),                           // the actual code/link
  assignedOrderId: uuid("assigned_order_id").references(() => orders.id),
  assignedAt: timestamp("assigned_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const webhookEvents = pgTable("webhook_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  source: text("source").notNull(),                // "nowpayments"
  payload: text("payload").notNull(),              // raw JSON for audit
  orderId: uuid("order_id").references(() => orders.id),
  processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const reviews = pgTable("reviews", {
  id: uuid("id").defaultRandom().primaryKey(),
  productId: text("product_id").references(() => products.id),  // optional — free-text "product" still ok
  product: text("product").notNull(),                             // snapshot label shown on the card
  stars: integer("stars").notNull(),                              // 1-5
  body: text("body").notNull(),
  customerEmail: text("customer_email"),                          // optional, not displayed
  approved: boolean("approved").notNull().default(false),         // admin moderation gate
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ── private schema ───────────────────────────────────────────────────────
// Internal-only tables. Customer-facing apps must not query these.

export const appSettings = privateSchema.table("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Admin pricing model: cost we pay + a market reference price. Used by
// Sheet > Revenue to compute markup and takehome. Decoupled from the
// catalog so editing here never affects what the customer sees.
export const staffRoles = privateSchema.table("staff_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  // 'admin' (admin + work), 'staff' (work only), 'affiliate' (affiliate only).
  permissionLevel: text("permission_level").notNull().default("staff"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Staff identity. Account numbers are never stored — only an argon2/scrypt
// hash mixed with the STAFF_ACCOUNT_PEPPER env secret. Prefix is the last
// 4 digits so admin UI can label rows without exposing the credential.
export const staffAccounts = privateSchema.table("staff_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull().default("staff"),
  accountNumberHash: text("account_number_hash").notNull(),
  prefix: text("prefix").notNull(),
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  payoutAddr: text("payout_addr"),
  payoutChain: text("payout_chain"),
  payModel: text("pay_model").notNull().default("none"),       // 'none' | 'fixed' | 'manual'
  payRateUsd: numeric("pay_rate_usd", { precision: 10, scale: 2 }),
  payScheduleKind: text("pay_schedule_kind"),                   // 'weekly' | 'biweekly' | 'monthly' | 'semimonthly'
  payScheduleAnchor: integer("pay_schedule_anchor"),            // dow 0-6 or dom 1-28
  lastPaidAt: timestamp("last_paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const payrollPeriods = privateSchema.table("payroll_periods", {
  id: uuid("id").defaultRandom().primaryKey(),
  label: text("label").notNull(),
  startDate: timestamp("start_date", { withTimezone: true }).notNull(),
  endDate: timestamp("end_date", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("draft"),
  revenueUsd: numeric("revenue_usd", { precision: 12, scale: 2 }).notNull().default("0"),
  affiliateCostUsd: numeric("affiliate_cost_usd", { precision: 12, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  appliedAt: timestamp("applied_at", { withTimezone: true }),
});

export const payrollAllocations = privateSchema.table("payroll_allocations", {
  id: uuid("id").defaultRandom().primaryKey(),
  periodId: uuid("period_id").notNull().references(() => payrollPeriods.id, { onDelete: "cascade" }),
  staffAccountId: uuid("staff_account_id").notNull().references(() => staffAccounts.id, { onDelete: "cascade" }),
  mode: text("mode").notNull(),
  value: numeric("value", { precision: 10, scale: 2 }).notNull(),
  computedUsd: numeric("computed_usd", { precision: 12, scale: 2 }).notNull().default("0"),
});

export const staffPendingEntries = privateSchema.table("staff_pending_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  staffAccountId: uuid("staff_account_id").notNull().references(() => staffAccounts.id, { onDelete: "cascade" }),
  amountUsd: numeric("amount_usd", { precision: 10, scale: 2 }).notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  payoutId: uuid("payout_id"),
});

// Admin audit log — append-only. Mirrors the shop schema.
export const adminEvents = privateSchema.table("admin_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventType: text("event_type").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id"),
  summary: text("summary").notNull(),
  meta: jsonb("meta").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const productPricing = privateSchema.table("product_pricing", {
  productId: text("product_id").primaryKey().references(() => products.id, { onDelete: "cascade" }),
  costPrice: numeric("cost_price"),
  marketPrice: numeric("market_price"),
  affiliatePct: numeric("affiliate_pct"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Product = typeof products.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type ProductKey = typeof productKeys.$inferSelect;
export type OrderLine = typeof orderLines.$inferSelect;
export type ProductPricing = typeof productPricing.$inferSelect;
export type Affiliate = typeof affiliates.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type CouponRedemption = typeof couponRedemptions.$inferSelect;
export type Payout = typeof payouts.$inferSelect;
export type PayoutLine = typeof payoutLines.$inferSelect;
export type StaffPendingEntry = typeof staffPendingEntries.$inferSelect;
export type PayrollPeriod = typeof payrollPeriods.$inferSelect;
export type PayrollAllocation = typeof payrollAllocations.$inferSelect;

// Canonical state values — referenced by webhooks, admin routes, UI.
export const PAYMENT_STATES = ["waiting", "confirming", "confirmed", "failed", "expired", "refunded"] as const;
export const FULFILLMENT_STATES = ["awaiting_payment", "processing", "awaiting_stock", "fulfilled", "cancelled"] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];
export type FulfillmentState = (typeof FULFILLMENT_STATES)[number];
