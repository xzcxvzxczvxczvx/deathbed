import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { staffPendingEntries } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// DELETE only allowed while the entry is still unpaid. Once a payout
// has drained it (paidAt set), it's locked for audit.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; entryId: string }> }) {
  const { id, entryId } = await params;
  const [existing] = await db.select().from(staffPendingEntries).where(eq(staffPendingEntries.id, entryId)).limit(1);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (existing.staffAccountId !== id) return NextResponse.json({ error: "id mismatch" }, { status: 400 });
  if (existing.paidAt) return NextResponse.json({ error: "entry already paid; cannot delete" }, { status: 409 });
  await db.delete(staffPendingEntries).where(and(eq(staffPendingEntries.id, entryId), isNull(staffPendingEntries.paidAt)));
  await logAdminEvent({
    eventType: "staff_pending_entry_delete",
    entityType: "staff",
    entityId: id,
    summary: `Removed queued $${existing.amountUsd} for staff`,
    meta: { staffId: id, entryId, amount: existing.amountUsd },
  });
  return NextResponse.json({ ok: true });
}
