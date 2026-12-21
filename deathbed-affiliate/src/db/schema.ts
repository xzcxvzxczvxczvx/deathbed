// Mirror of the shop schema — only the tables the affiliate panel reads/writes.
import { pgTable, pgSchema, text, integer, numeric, boolean, timestamp, uuid } from "drizzle-orm/pg-core";

export const privateSchema = pgSchema("private");

export const staffRoles = privateSchema.table("staff_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  permissionLevel: text("permission_level").notNull().default("staff"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const staffAccounts = privateSchema.table("staff_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull().default("staff"),
  accountNumberHash: text("account_number_hash").notNull(),
  prefix: text("prefix").notNull(),
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const affiliates = pgTable("affiliates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  payoutAddr: text("payout_addr"),
  payoutChain: text("payout_chain"),
  staffAccountId: uuid("staff_account_id"),
  commissionPct: numeric("commission_pct", { precision: 5, scale: 2 }),
  notes: text("notes"),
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

export const couponRedemptions = pgTable("coupon_redemptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  couponId: uuid("coupon_id").notNull().references(() => coupons.id),
  orderId: uuid("order_id").notNull(),
  customerEmail: text("customer_email"),
  discountApplied: numeric("discount_applied", { precision: 10, scale: 2 }).notNull(),
  affiliateId: uuid("affiliate_id").references(() => affiliates.id),
  affiliateCommission: numeric("affiliate_commission", { precision: 10, scale: 2 }),
  confirmed: boolean("confirmed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
});

export const payouts = pgTable("payouts", {
  id: uuid("id").defaultRandom().primaryKey(),
  affiliateId: uuid("affiliate_id").notNull().references(() => affiliates.id),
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
  redemptionId: uuid("redemption_id").notNull().unique(),
  amountUsd: numeric("amount_usd", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type StaffAccount = typeof staffAccounts.$inferSelect;
export type Affiliate = typeof affiliates.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type CouponRedemption = typeof couponRedemptions.$inferSelect;
export type Payout = typeof payouts.$inferSelect;
