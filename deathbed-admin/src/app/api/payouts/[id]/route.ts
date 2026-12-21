import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { payouts } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// PATCH /api/payouts/[id] — confirm or fail an existing payout, or update
// the tx hash after a manual send. Body fields are all optional; only
// the ones present are applied.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: { status?: "sent" | "confirmed" | "failed"; txHash?: string; failureReason?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const [existing] = await db.select().from(payouts).where(eq(payouts.id, id)).limit(1);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  const patch: Partial<typeof payouts.$inferInsert> = {};
  if (body.status === "sent") patch.status = "sent";
  if (body.status === "confirmed") { patch.status = "confirmed"; patch.confirmedAt = new Date(); }
  if (body.status === "failed") { patch.status = "failed"; patch.failureReason = body.failureReason ?? null; }
  if (typeof body.txHash === "string" && body.txHash.trim()) patch.txHash = body.txHash.trim();
  if (Object.keys(patch).length === 0) return NextResponse.json({ ok: true, payout: existing });

  const [row] = await db.update(payouts).set(patch).where(eq(payouts.id, id)).returning();
  await logAdminEvent({
    eventType: "payout_update",
    entityType: "affiliate",
    entityId: existing.affiliateId,
    summary: `Updated payout ${id.slice(0, 8)} → ${row.status}`,
    meta: { payoutId: id, before: { status: existing.status, txHash: existing.txHash }, after: patch },
  });
  return NextResponse.json({ ok: true, payout: row });
}
