import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { reviews } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";
import { getCurrentStaff } from "@/db/current-staff";

export const runtime = "nodejs";

// PATCH /api/reviews/:id  body: { approved: boolean }
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: { approved?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  if (typeof body.approved !== "boolean") {
    return NextResponse.json({ error: "approved must be boolean" }, { status: 400 });
  }
  const [existing] = await db.select().from(reviews).where(eq(reviews.id, id)).limit(1);
  await db.update(reviews).set({ approved: body.approved }).where(eq(reviews.id, id));

  const staff = await getCurrentStaff();
  if (body.approved) {
    await logAdminEvent({
      eventType: "review_approve",
      entityType: "review",
      entityId: id,
      summary: staff
        ? `${staff.name} approved review for ${existing?.product ?? "unknown product"}`
        : `Approved review for ${existing?.product ?? "unknown product"}`,
      meta: {
        reviewId: id,
        product: existing?.product,
        stars: existing?.stars,
        staffId: staff?.id ?? null,
        staffName: staff?.name ?? null,
      },
    });
  } else {
    await logAdminEvent({
      eventType: "review_unapprove",
      entityType: "review",
      entityId: id,
      summary: staff
        ? `${staff.name} un-approved review for ${existing?.product ?? "unknown product"}`
        : `Un-approved review for ${existing?.product ?? "unknown product"}`,
      meta: { reviewId: id, staffId: staff?.id ?? null, staffName: staff?.name ?? null },
    });
  }
  return NextResponse.json({ ok: true });
}

// DELETE /api/reviews/:id
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [existing] = await db.select().from(reviews).where(eq(reviews.id, id)).limit(1);
  await db.delete(reviews).where(eq(reviews.id, id));
  const staff = await getCurrentStaff();
  await logAdminEvent({
    eventType: "review_delete",
    entityType: "review",
    entityId: id,
    summary: staff
      ? `${staff.name} deleted review for ${existing?.product ?? "unknown product"}`
      : `Deleted review for ${existing?.product ?? "unknown product"}`,
    meta: { reviewId: id, staffId: staff?.id ?? null, staffName: staff?.name ?? null },
  });
  return NextResponse.json({ ok: true });
}
