import { NextResponse } from "next/server";
import { eq, and, isNull, desc } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts, staffPendingEntries } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// GET /api/staff/[id]/pending-entries — list unpaid manual entries for
// this staff member, most recent first. Used by the Work tab to show
// the queue and let admin remove unpaid rows.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rows = await db
    .select()
    .from(staffPendingEntries)
    .where(and(eq(staffPendingEntries.staffAccountId, id), isNull(staffPendingEntries.paidAt)))
    .orderBy(desc(staffPendingEntries.createdAt));
  return NextResponse.json({ entries: rows });
}

// POST — add a new "owe $X for reason Y" line to the queue.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: { amountUsd?: number | string; reason?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const amount = Number(body.amountUsd);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "amountUsd must be a positive number" }, { status: 400 });
  }
  const reason = typeof body.reason === "string" ? body.reason.trim() || null : null;
  const [staff] = await db.select().from(staffAccounts).where(eq(staffAccounts.id, id)).limit(1);
  if (!staff) return NextResponse.json({ error: "staff not found" }, { status: 404 });
  const [row] = await db.insert(staffPendingEntries).values({
    staffAccountId: id,
    amountUsd: amount.toFixed(2),
    reason,
  }).returning();
  await logAdminEvent({
    eventType: "staff_pending_entry_create",
    entityType: "staff",
    entityId: id,
    summary: `Queued $${amount.toFixed(2)} for ${staff.name}${reason ? ` — ${reason}` : ""}`,
    meta: { staffId: id, entryId: row.id, amount, reason },
  });
  return NextResponse.json({ ok: true, entry: row });
}
