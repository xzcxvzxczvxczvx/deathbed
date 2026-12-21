import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { coupons } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  // Patch only the fields we got. Anything missing is left untouched.
  const patch: Record<string, unknown> = {};
  if (typeof body.active === "boolean") patch.active = body.active;
  if (body.affiliateId !== undefined) patch.affiliateId = body.affiliateId ? String(body.affiliateId) : null;
  if (body.discountType !== undefined) {
    const t = String(body.discountType);
    if (t !== "percent" && t !== "fixed") return NextResponse.json({ error: "bad discountType" }, { status: 400 });
    patch.discountType = t;
  }
  if (body.discountValue !== undefined) {
    const v = String(body.discountValue);
    if (!/^\d+(\.\d{1,2})?$/.test(v)) return NextResponse.json({ error: "bad discountValue" }, { status: 400 });
    patch.discountValue = v;
  }
  if (body.commissionPctOverride !== undefined) {
    patch.commissionPctOverride = body.commissionPctOverride === "" || body.commissionPctOverride == null
      ? null : String(body.commissionPctOverride);
  }
  if (body.maxRedemptions !== undefined) {
    patch.maxRedemptions = body.maxRedemptions === "" || body.maxRedemptions == null
      ? null : Number(body.maxRedemptions);
  }
  if (body.minSubtotal !== undefined) {
    patch.minSubtotal = body.minSubtotal === "" || body.minSubtotal == null
      ? null : String(body.minSubtotal);
  }
  if (body.expiresAt !== undefined) {
    patch.expiresAt = body.expiresAt ? new Date(String(body.expiresAt)) : null;
  }
  if (body.notes !== undefined) patch.notes = body.notes ? String(body.notes) : null;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }

  const [row] = await db.update(coupons).set(patch).where(eq(coupons.id, id)).returning();
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  await logAdminEvent({
    eventType: "coupon_update",
    entityType: "coupon",
    entityId: row.id,
    summary: `Updated coupon ${row.code} — ${Object.keys(patch).join(", ")}`,
    meta: { code: row.code, patch },
  });
  return NextResponse.json({ ok: true, coupon: row });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Soft delete via active=false would be safer (preserves redemption history)
  // but we cascade-delete the coupon row itself — coupon_redemptions FK is
  // NOT cascading from coupons, so redemption rows would orphan. For now,
  // we forbid hard delete if redemptions exist; the admin can deactivate instead.
  const [row] = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  if ((row.redeemedCount ?? 0) > 0) {
    return NextResponse.json(
      { error: "coupon has redemptions — deactivate instead of deleting" },
      { status: 409 },
    );
  }
  await db.delete(coupons).where(eq(coupons.id, id));
  await logAdminEvent({
    eventType: "coupon_delete",
    entityType: "coupon",
    entityId: id,
    summary: `Deleted coupon ${row.code}`,
    meta: { code: row.code },
  });
  return NextResponse.json({ ok: true });
}
