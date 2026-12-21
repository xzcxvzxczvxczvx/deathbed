import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts } from "@/db/schema";
import { generateAccountNumber, hashAccountNumber, lastFour, formatAccountNumber } from "@/db/staff-auth";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// POST /api/staff/[id]/regenerate — invalidates the existing number by
// replacing the hash + prefix, returns the fresh plaintext number ONCE.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const number = generateAccountNumber();
  const [row] = await db.update(staffAccounts).set({
    accountNumberHash: hashAccountNumber(number),
    prefix: lastFour(number),
    // Also reactivate if it was off — admin is intentionally re-handing
    // out a number, presumably to use it.
    active: true,
  }).where(eq(staffAccounts.id, id)).returning();
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  await logAdminEvent({
    eventType: "staff_regenerate",
    entityType: "staff",
    entityId: row.id,
    summary: `Regenerated account number for ${row.name} (···· ${row.prefix})`,
    meta: { staffId: row.id, staffName: row.name, prefix: row.prefix },
  });
  return NextResponse.json({
    ok: true,
    staff: { id: row.id, name: row.name, role: row.role, prefix: row.prefix },
    accountNumber: number,
    accountNumberFormatted: formatAccountNumber(number),
  });
}
