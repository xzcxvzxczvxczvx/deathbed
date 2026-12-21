// Coupon validation + redemption helpers. Used by:
//   • /api/coupon/validate (preview only — no writes)
//   • /api/checkout/cart  and  /api/checkout/crypto (apply discount + record)
//   • /api/webhooks/nowpayments (confirm redemption when payment lands)
//
// All math lives here so we never trust client-supplied totals.

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { coupons, couponRedemptions, affiliates, orders } from "@/db/schema";
import type { Coupon, Affiliate } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export type CouponValidation =
  | {
      valid: true;
      coupon: Coupon;
      affiliate: Affiliate | null;
      discountAmount: number;
      finalTotal: number;
    }
  | { valid: false; reason: string };

export async function validateCoupon(rawCode: string, subtotal: number): Promise<CouponValidation> {
  const code = String(rawCode ?? "").trim();
  if (!code) return { valid: false, reason: "Enter a code." };
  if (!(subtotal > 0)) return { valid: false, reason: "Nothing to discount." };

  // Case-insensitive lookup so WELCOME10 / Welcome10 / welcome10 all match.
  const [c] = await db
    .select()
    .from(coupons)
    .where(sql`lower(${coupons.code}) = lower(${code})`)
    .limit(1);
  if (!c) return { valid: false, reason: "That code doesn't exist." };
  if (!c.active) return { valid: false, reason: "Code is no longer active." };
  if (c.expiresAt && new Date(c.expiresAt) < new Date()) {
    return { valid: false, reason: "Code has expired." };
  }
  if (c.maxRedemptions != null && (c.redeemedCount ?? 0) >= c.maxRedemptions) {
    return { valid: false, reason: "Code has reached its usage cap." };
  }
  if (c.minSubtotal != null && subtotal < Number(c.minSubtotal)) {
    return {
      valid: false,
      reason: `Order must be at least $${Number(c.minSubtotal).toFixed(2)} to use this code.`,
    };
  }

  // Compute the discount in dollars and clamp to the subtotal so a 200%-off
  // code never produces a negative total.
  const value = Number(c.discountValue);
  const raw = c.discountType === "percent" ? subtotal * (value / 100) : value;
  const discountAmount = Math.min(subtotal, Math.max(0, Math.round(raw * 100) / 100));
  const finalTotal = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);

  let affiliate: Affiliate | null = null;
  if (c.affiliateId) {
    const [a] = await db.select().from(affiliates).where(eq(affiliates.id, c.affiliateId)).limit(1);
    affiliate = a ?? null;
  }

  return { valid: true, coupon: c, affiliate, discountAmount, finalTotal };
}

// Records a redemption row, increments coupon.redeemed_count, and stamps the
// snapshot fields on the order. confirmed=false until the webhook flips it.
// Called inside the checkout endpoints AFTER the order row exists but before
// the response. Best-effort: if any of the writes fails we log but don't
// blow up the checkout — the order is still valid, just uncoupond.
export async function applyAndRecord(opts: {
  validation: Extract<CouponValidation, { valid: true }>;
  orderId: string;
  customerEmail: string | null;
}): Promise<void> {
  const { validation, orderId, customerEmail } = opts;
  const { coupon, affiliate, discountAmount } = validation;
  // Snapshot the product name onto the audit event so the activity log can
  // tell the admin what was bought without joining back to orders.
  const [orderRow] = await db
    .select({ productName: orders.productName })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  const productName = orderRow?.productName ?? null;

  // Commission: per-coupon override beats affiliate default. Null on both
  // sides → no commission (still record the redemption with 0).
  const commissionPct =
    coupon.commissionPctOverride != null
      ? Number(coupon.commissionPctOverride)
      : affiliate?.commissionPct != null
        ? Number(affiliate.commissionPct)
        : 0;
  const affiliateCommission = affiliate
    ? Math.round((validation.finalTotal * commissionPct) / 100 * 100) / 100
    : null;

  await db.insert(couponRedemptions).values({
    couponId: coupon.id,
    orderId,
    customerEmail,
    discountApplied: discountAmount.toFixed(2),
    affiliateId: affiliate?.id ?? null,
    affiliateCommission: affiliateCommission != null ? affiliateCommission.toFixed(2) : null,
    confirmed: false,
  });

  await db
    .update(coupons)
    .set({ redeemedCount: sql`${coupons.redeemedCount} + 1` })
    .where(eq(coupons.id, coupon.id));

  await db
    .update(orders)
    .set({
      couponCode: coupon.code,
      discountApplied: discountAmount.toFixed(2),
      affiliateId: affiliate?.id ?? null,
    })
    .where(eq(orders.id, orderId));

  await logAdminEvent({
    eventType: "redemption",
    entityType: "redemption",
    entityId: orderId,
    summary: affiliate
      ? `${coupon.code} used on ${productName ?? orderId.slice(0, 8)} — −$${discountAmount.toFixed(2)} (affiliate ${affiliate.name}${affiliateCommission != null ? `, owed $${affiliateCommission.toFixed(2)}` : ""})`
      : `${coupon.code} used on ${productName ?? orderId.slice(0, 8)} — −$${discountAmount.toFixed(2)}`,
    meta: {
      orderId,
      productName,
      couponId: coupon.id,
      couponCode: coupon.code,
      discountApplied: discountAmount,
      affiliateId: affiliate?.id ?? null,
      affiliateName: affiliate?.name ?? null,
      affiliateCommission,
      customerEmail,
    },
  });
}

// Webhook hook — flip every pending redemption for this order to confirmed.
// Idempotent: re-running on a finished order is a no-op.
export async function confirmRedemptionsForOrder(orderId: string): Promise<void> {
  const flipped = await db
    .update(couponRedemptions)
    .set({ confirmed: true, confirmedAt: new Date() })
    .where(and(eq(couponRedemptions.orderId, orderId), eq(couponRedemptions.confirmed, false)))
    .returning();
  for (const r of flipped) {
    await logAdminEvent({
      eventType: "redemption_confirmed",
      entityType: "redemption",
      entityId: orderId,
      summary: `Order ${orderId.slice(0, 8)} paid — redemption confirmed${r.affiliateCommission ? ` ($${Number(r.affiliateCommission).toFixed(2)} commission earned)` : ""}`,
      meta: {
        orderId,
        redemptionId: r.id,
        couponId: r.couponId,
        affiliateId: r.affiliateId,
        affiliateCommission: r.affiliateCommission,
      },
    });
  }
}
