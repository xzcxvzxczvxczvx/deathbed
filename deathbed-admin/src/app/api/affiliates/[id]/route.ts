import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { affiliates, coupons, couponRedemptions } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const v = String(body.name).trim();
    if (!v) return NextResponse.json({ error: "name required" }, { status: 400 });
    patch.name = v;
  }
  if (body.email !== undefined) patch.email = body.email ? String(body.email).trim() : null;
  if (body.payoutAddr !== undefined) patch.payoutAddr = body.payoutAddr ? String(body.payoutAddr).trim() : null;
  if (body.commissionPct !== undefined) {
    patch.commissionPct = body.commissionPct === "" || body.commissionPct == null
      ? null : String(body.commissionPct);
  }
  if (body.notes !== undefined) patch.notes = body.notes ? String(body.notes) : null;

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }
  const [row] = await db.update(affiliates).set(patch).where(eq(affiliates.id, id)).returning();
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  await logAdminEvent({
    eventType: "affiliate_update",
    entityType: "affiliate",
    entityId: row.id,
    summary: `Updated affiliate ${row.name} — ${Object.keys(patch).join(", ")}`,
    meta: { name: row.name, patch },
  });
  return NextResponse.json({ ok: true, affiliate: row });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Block delete if any coupons still point here (FK would cascade nulls
  // but we don't want silent orphaning of attribution).
  const [c] = await db
    .select({ count: sql<number>`count(*)` })
    .from(coupons)
    .where(eq(coupons.affiliateId, id));
  if (Number(c?.count ?? 0) > 0) {
    return NextResponse.json(
      { error: "affiliate has coupons — reassign or delete those first" },
      { status: 409 },
    );
  }
  const [r] = await db
    .select({ count: sql<number>`count(*)` })
    .from(couponRedemptions)
    .where(eq(couponRedemptions.affiliateId, id));
  if (Number(r?.count ?? 0) > 0) {
    return NextResponse.json(
      { error: "affiliate has redemption history — can't delete (audit log preserved)" },
      { status: 409 },
    );
  }
  const [existing] = await db.select().from(affiliates).where(eq(affiliates.id, id)).limit(1);
  await db.delete(affiliates).where(eq(affiliates.id, id));
  await logAdminEvent({
    eventType: "affiliate_delete",
    entityType: "affiliate",
    entityId: id,
    summary: `Deleted affiliate ${existing?.name ?? id}`,
    meta: { name: existing?.name },
  });
  return NextResponse.json({ ok: true });
}
