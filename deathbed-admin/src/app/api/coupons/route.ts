import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { coupons, couponRedemptions, affiliates } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";
import { getCurrentStaff } from "@/db/current-staff";

export const runtime = "nodejs";

// GET /api/coupons — list all coupons with affiliate name + confirmed
// redemption stats joined in for the table UI.
export async function GET() {
  const rows = await db
    .select({
      id: coupons.id,
      code: coupons.code,
      discountType: coupons.discountType,
      discountValue: coupons.discountValue,
      affiliateId: coupons.affiliateId,
      affiliateName: affiliates.name,
      commissionPctOverride: coupons.commissionPctOverride,
      maxRedemptions: coupons.maxRedemptions,
      redeemedCount: coupons.redeemedCount,
      minSubtotal: coupons.minSubtotal,
      active: coupons.active,
      expiresAt: coupons.expiresAt,
      notes: coupons.notes,
      createdAt: coupons.createdAt,
      confirmedRedemptions: sql<number>`(
        SELECT COUNT(*) FROM coupon_redemptions r
        WHERE r.coupon_id = ${coupons.id} AND r.confirmed = true
      )`,
      confirmedRevenue: sql<string>`(
        SELECT COALESCE(SUM(o.amount), 0) FROM coupon_redemptions r
        JOIN orders o ON o.id = r.order_id
        WHERE r.coupon_id = ${coupons.id} AND r.confirmed = true
      )`,
    })
    .from(coupons)
    .leftJoin(affiliates, eq(coupons.affiliateId, affiliates.id))
    .orderBy(desc(coupons.createdAt));
  return NextResponse.json({ coupons: rows });
}

// POST /api/coupons — create. Code must be unique (case-insensitive).
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const code = String(body.code ?? "").trim().toUpperCase();
  const discountType = String(body.discountType ?? "").trim();
  const discountValueRaw = String(body.discountValue ?? "").trim();
  const affiliateId = body.affiliateId ? String(body.affiliateId) : null;
  const maxRedemptions = body.maxRedemptions != null && body.maxRedemptions !== ""
    ? Number(body.maxRedemptions) : null;
  const minSubtotal = body.minSubtotal != null && body.minSubtotal !== ""
    ? String(body.minSubtotal) : null;
  const commissionPctOverride = body.commissionPctOverride != null && body.commissionPctOverride !== ""
    ? String(body.commissionPctOverride) : null;
  const expiresAt = body.expiresAt && typeof body.expiresAt === "string"
    ? new Date(body.expiresAt) : null;
  const notes = typeof body.notes === "string" ? body.notes : null;

  if (!/^[A-Z0-9][A-Z0-9_-]{1,40}$/.test(code)) {
    return NextResponse.json({ error: "code must be 2-41 chars, A-Z 0-9 _ -" }, { status: 400 });
  }
  if (discountType !== "percent" && discountType !== "fixed") {
    return NextResponse.json({ error: "discountType must be 'percent' or 'fixed'" }, { status: 400 });
  }
  if (!/^\d+(\.\d{1,2})?$/.test(discountValueRaw)) {
    return NextResponse.json({ error: "discountValue must be a positive number" }, { status: 400 });
  }
  if (discountType === "percent" && Number(discountValueRaw) > 100) {
    return NextResponse.json({ error: "percent discount can't exceed 100" }, { status: 400 });
  }
  if (maxRedemptions != null && (!Number.isInteger(maxRedemptions) || maxRedemptions < 1)) {
    return NextResponse.json({ error: "maxRedemptions must be a positive integer" }, { status: 400 });
  }

  // Case-insensitive dupe check.
  const [dup] = await db.select().from(coupons).where(sql`lower(${coupons.code}) = lower(${code})`).limit(1);
  if (dup) return NextResponse.json({ error: "code already exists" }, { status: 409 });

  const [row] = await db.insert(coupons).values({
    code,
    discountType,
    discountValue: discountValueRaw,
    affiliateId,
    commissionPctOverride,
    maxRedemptions,
    minSubtotal,
    expiresAt,
    notes,
    active: body.active !== false,
  }).returning();

  const staff = await getCurrentStaff();
  await logAdminEvent({
    eventType: "coupon_create",
    entityType: "coupon",
    entityId: row.id,
    summary: staff
      ? `${staff.name} created coupon ${row.code} — ${discountType === "percent" ? `${Number(row.discountValue)}% off` : `$${Number(row.discountValue).toFixed(2)} off`}`
      : `Created coupon ${row.code} — ${discountType === "percent" ? `${Number(row.discountValue)}% off` : `$${Number(row.discountValue).toFixed(2)} off`}`,
    meta: {
      code: row.code,
      discountType,
      discountValue: row.discountValue,
      affiliateId: row.affiliateId,
      staffId: staff?.id ?? null,
      staffName: staff?.name ?? null,
    },
  });
  return NextResponse.json({ ok: true, coupon: row });
}
