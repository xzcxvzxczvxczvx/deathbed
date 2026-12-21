import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts } from "@/db/schema";
import { generateAccountNumber, hashAccountNumber, lastFour, formatAccountNumber } from "@/db/staff-auth";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// GET /api/staff — list. Never returns the account_number_hash — only the
// human-friendly fields admin needs to manage rows.
export async function GET() {
  const rows = await db
    .select({
      id: staffAccounts.id,
      name: staffAccounts.name,
      role: staffAccounts.role,
      prefix: staffAccounts.prefix,
      active: staffAccounts.active,
      notes: staffAccounts.notes,
      lastSeenAt: staffAccounts.lastSeenAt,
      createdAt: staffAccounts.createdAt,
    })
    .from(staffAccounts)
    .orderBy(desc(staffAccounts.createdAt));
  return NextResponse.json({ staff: rows });
}

// POST /api/staff — create. Returns the fresh 16-digit number ONCE in the
// response. Caller is responsible for displaying/copying — server never
// retains plaintext beyond this response.
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const name = String(body.name ?? "").trim();
  const role = String(body.role ?? "staff");
  const notes = typeof body.notes === "string" ? body.notes : null;
  if (!name || name.length > 100) {
    return NextResponse.json({ error: "name required (max 100)" }, { status: 400 });
  }
  // Role must match a row in staff_roles. Falls back to allowing anything if
  // the table is empty (so the bootstrap script still works pre-migration).
  const { staffRoles } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const [roleRow] = await db.select().from(staffRoles).where(eq(staffRoles.name, role)).limit(1);
  const anyRoles = roleRow ? true : (await db.select().from(staffRoles).limit(1)).length > 0;
  if (anyRoles && !roleRow) {
    return NextResponse.json({ error: `role "${role}" not in roles list` }, { status: 400 });
  }
  const number = generateAccountNumber();
  const [row] = await db.insert(staffAccounts).values({
    name,
    role,
    accountNumberHash: hashAccountNumber(number),
    prefix: lastFour(number),
    notes,
  }).returning();
  await logAdminEvent({
    eventType: "staff_create",
    entityType: "staff",
    entityId: row.id,
    summary: `Created staff account ${row.name} (${role}, ···· ${row.prefix})`,
    meta: { staffId: row.id, staffName: name, role, prefix: row.prefix },
  });
  return NextResponse.json({
    ok: true,
    staff: { id: row.id, name: row.name, role: row.role, prefix: row.prefix },
    // Plaintext number — show ONCE.
    accountNumber: number,
    accountNumberFormatted: formatAccountNumber(number),
  });
}
