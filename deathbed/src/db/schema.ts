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

// ── Affiliates / Coupons ─────────────────────────────────────────────────
// A coupon is the discount. A coupon may be owned by an affiliate, in which
// case it doubles as the referral track for that affiliate. coupon_redemptions
// is the audit log that drives affiliate payouts (only "confirmed" rows count,
// flipped by the NowPayments webhook on payment_status=finished).

export const affiliates = pgTable("affiliates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  payoutAddr: text("payout_addr"),                                  // crypto wallet for payouts
  payoutChain: text("payout_chain"),                                // 'usdt-trc20' | 'usdt-erc20' | 'btc' | 'ltc' | 'doge' | 'sol' | 'eth' | 'bnb-bsc' | 'tron'
  staffAccountId: uuid("staff_account_id"),                         // FK to private.staff_accounts.id (role='affiliate') — used for deathbed-affiliate login
  commissionPct: numeric("commission_pct", { precision: 5, scale: 2 }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// One row per attempt to pay an affiliate, regardless of whether it succeeded.
// Status flow: 'pending' → 'sent' (Turnkey accepted, broadcast) → 'confirmed'
// (network finalised the tx) or 'failed'. The 'manual' method shortcircuits:
// admin pastes the tx hash into the UI, status jumps straight to 'sent', no
// Turnkey call. payout_lines maps which coupon_redemptions were bundled in.
export const payouts = pgTable("payouts", {
  id: uuid("id").defaultRandom().primaryKey(),
  // Either affiliateId OR staffAccountId is set on each payout row.
  // App-level invariant; not DB-enforced because cross-schema check
  // constraints are awkward.
  affiliateId: uuid("affiliate_id").references(() => affiliates.id),
  staffAccountId: uuid("staff_account_id"), // FK to private.staff_accounts.id (cross-schema, soft ref)
  chain: text("chain").notNull(),                                    // same enum as affiliates.payoutChain
  asset: text("asset").notNull(),                                    // 'BTC' | 'ETH' | 'USDT' | 'SOL' | ...
  destinationAddr: text("destination_addr").notNull(),               // snapshot at payout time
  amountUsd: numeric("amount_usd", { precision: 10, scale: 2 }).notNull(),
  amountNative: text("amount_native"),                               // exact on-chain figure (string to preserve precision)
  method: text("method").notNull().default("turnkey"),               // 'turnkey' | 'manual'
  status: text("status").notNull().default("pending"),               // 'pending' | 'sent' | 'confirmed' | 'failed'
  turnkeyActivityId: text("turnkey_activity_id"),                    // Turnkey's request id for the signing activity
  txHash: text("tx_hash"),                                           // on-chain tx hash once broadcast
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
});

// Each coupon_redemption can be paid out in exactly one payout. The unique
// constraint on redemption_id prevents double-payment.
export const payoutLines = pgTable("payout_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  payoutId: uuid("payout_id").notNull().references(() => payouts.id, { onDelete: "cascade" }),
  redemptionId: uuid("redemption_id").notNull().references(() => couponRedemptions.id).unique(),
  amountUsd: numeric("amount_usd", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const coupons = pgTable("coupons", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),                            // canonical uppercase, matched case-insensitively
  discountType: text("discount_type").notNull(),                    // 'percent' | 'fixed'
  discountValue: numeric("discount_value", { precision: 10, scale: 2 }).notNull(),
  affiliateId: uuid("affiliate_id").references(() => affiliates.id),
  commissionPctOverride: numeric("commission_pct_override", { precision: 5, scale: 2 }), // null → fall back to affiliate.commissionPct
  maxRedemptions: integer("max_redemptions"),                       // null = unlimited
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
  // Coupon snapshot: code as typed, dollar discount applied at write-time,
  // and the affiliate (if any) that gets credited when the order confirms.
  // Denormalised on the order so historical pricing reads cleanly even if the
  // coupon is later edited / deactivated.
  couponCode: text("coupon_code"),
  discountApplied: numeric("discount_applied", { precision: 10, scale: 2 }),
  affiliateId: uuid("affiliate_id").references(() => affiliates.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
});

// Audit log of coupon usage. One row per (coupon, order). Affiliate payouts
// only count rows where `confirmed = true` (flipped by the NowPayments
// webhook on payment_status=finished), so abandoned orders never inflate
// the affiliate's balance.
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

// Key/value settings store for admin-configurable runtime toggles.
// Values are jsonb so each setting picks its own shape. Read with the
// helper in src/db/app-settings.ts so callers don't deal with JSON.
export const appSettings = privateSchema.table("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Admin pricing model: cost we pay + a market reference price. Used by
// Sheet > Revenue to compute markup and takehome. Decoupled from the
// catalog so editing here never affects what the customer sees.
// Role registry — admin can rename / add / delete from /work. staff_accounts.role
// holds the text name, not an FK, so a rename updates all rows in one
// transaction (handled in the API route) rather than nullifying anything.
export const staffRoles = privateSchema.table("staff_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  // Which app(s) this role can sign into. 'admin' = admin panel + work
  // panel; 'staff' = work panel only; 'affiliate' = affiliate panel only.
  // Enforced at login in each app — checked against the joined role row.
  permissionLevel: text("permission_level").notNull().default("staff"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Staff identity. The actual 16-digit account number is never stored —
// `account_number_hash` is a scrypt hash mixed with the STAFF_ACCOUNT_PEPPER
// env secret. `prefix` keeps the last 4 digits so the admin UI can label
// the row ("···· 1234") without ever exposing the credential. Forgotten /
// compromised numbers are remediated by regeneration (new number printed
// once, old hash replaced), never recovered.
export const staffAccounts = privateSchema.table("staff_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull().default("staff"),   // "owner" | "admin" | "staff"
  accountNumberHash: text("account_number_hash").notNull(),
  prefix: text("prefix").notNull(),                // last 4 digits — non-secret
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  // Payout fields. payoutAddr/payoutChain mirror the affiliate fields.
  // payModel governs how the auto-payout runner sources "owed" amount:
  //   'none'   — never auto-paid
  //   'fixed'  — pay `payRateUsd` on the calendar schedule below
  //   'manual' — admin queues line items in staff_pending_entries; runner drains them
  // For fixed: paySchedule = 'weekly'|'biweekly'|'monthly'|'semimonthly'.
  //   weekly/biweekly: payScheduleAnchor = 0..6 (day-of-week, 0=Sun)
  //   monthly:         payScheduleAnchor = 1..28 (day-of-month)
  //   semimonthly:     fires on 1st AND 15th (anchor unused)
  payoutAddr: text("payout_addr"),
  payoutChain: text("payout_chain"),
  payModel: text("pay_model").notNull().default("none"),
  payRateUsd: numeric("pay_rate_usd", { precision: 10, scale: 2 }),
  payScheduleKind: text("pay_schedule_kind"),
  payScheduleAnchor: integer("pay_schedule_anchor"),
  lastPaidAt: timestamp("last_paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Payroll periods: persistent record of "for the window ending Y, here's
// what revenue was, what we paid affiliates, what was left, and how it
// was split among staff." Applying a draft period writes one
// staff_pending_entry per allocation row so the runner pays them out.
export const payrollPeriods = privateSchema.table("payroll_periods", {
  id: uuid("id").defaultRandom().primaryKey(),
  label: text("label").notNull(),                                                  // e.g. "Pay period ending 2026-05-19"
  startDate: timestamp("start_date", { withTimezone: true }).notNull(),
  endDate: timestamp("end_date", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("draft"),                                // 'draft' | 'applied'
  revenueUsd: numeric("revenue_usd", { precision: 12, scale: 2 }).notNull().default("0"),
  affiliateCostUsd: numeric("affiliate_cost_usd", { precision: 12, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  appliedAt: timestamp("applied_at", { withTimezone: true }),
});

// One row per staff member per period. mode='fixed' uses value as USD;
// mode='percent' uses value as % of leftover (revenueUsd - affiliateCostUsd).
// computedUsd is what we'll actually pay — snapshotted at apply time so
// later changes to revenue/affiliate numbers don't retroactively shift it.
export const payrollAllocations = privateSchema.table("payroll_allocations", {
  id: uuid("id").defaultRandom().primaryKey(),
  periodId: uuid("period_id").notNull().references(() => payrollPeriods.id, { onDelete: "cascade" }),
  staffAccountId: uuid("staff_account_id").notNull().references(() => staffAccounts.id, { onDelete: "cascade" }),
  mode: text("mode").notNull(),                                                     // 'fixed' | 'percent'
  value: numeric("value", { precision: 10, scale: 2 }).notNull(),                   // $ or %
  computedUsd: numeric("computed_usd", { precision: 12, scale: 2 }).notNull().default("0"),
});

// Manual-entries queue for staff with payModel='manual'. Admin adds a row
// (amount + reason); the next cron pass pays the sum and stamps paidAt.
// `payoutId` links the entry to the payout that drained it for audit.
export const staffPendingEntries = privateSchema.table("staff_pending_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  staffAccountId: uuid("staff_account_id").notNull().references(() => staffAccounts.id, { onDelete: "cascade" }),
  amountUsd: numeric("amount_usd", { precision: 10, scale: 2 }).notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  payoutId: uuid("payout_id"),
});

// Persistent audit trail for the admin: who created/edited/deleted what,
// plus every redemption + confirmation. Anything that happens to coupons,
// affiliates, or order attribution gets a row here. Searchable from the
// admin UI. Append-only — we never UPDATE or DELETE from this table.
export const adminEvents = privateSchema.table("admin_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventType: text("event_type").notNull(),     // "coupon_create" | "coupon_update" | "coupon_delete" | "affiliate_create" | "affiliate_update" | "affiliate_delete" | "redemption" | "redemption_confirmed"
  entityType: text("entity_type").notNull(),   // "coupon" | "affiliate" | "redemption"
  entityId: uuid("entity_id"),                 // optional FK target; we don't enforce so deletes don't cascade
  summary: text("summary").notNull(),          // human-readable one-liner shown in the UI table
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
export type AdminEvent = typeof adminEvents.$inferSelect;
export type StaffAccount = typeof staffAccounts.$inferSelect;
export type StaffRole = typeof staffRoles.$inferSelect;
export type Affiliate = typeof affiliates.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type CouponRedemption = typeof couponRedemptions.$inferSelect;
export const COUPON_DISCOUNT_TYPES = ["percent", "fixed"] as const;
export type CouponDiscountType = (typeof COUPON_DISCOUNT_TYPES)[number];

// Canonical state values — referenced by webhooks, admin routes, UI.
export const PAYMENT_STATES = ["waiting", "confirming", "confirmed", "failed", "expired", "refunded"] as const;
export const FULFILLMENT_STATES = ["awaiting_payment", "processing", "awaiting_stock", "fulfilled", "cancelled"] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];
export type FulfillmentState = (typeof FULFILLMENT_STATES)[number];
