import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { affiliates, couponRedemptions, staffAccounts, staffRoles } from "@/db/schema";
import { generateAccountNumber, hashAccountNumber, lastFour, formatAccountNumber } from "@/db/staff-auth";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

export async function GET() {
  const rows = await db
    .select({
      id: affiliates.id,
      name: affiliates.name,
      email: affiliates.email,
      payoutAddr: affiliates.payoutAddr,
      payoutChain: affiliates.payoutChain,
      staffAccountId: affiliates.staffAccountId,
      commissionPct: affiliates.commissionPct,
      notes: affiliates.notes,
      createdAt: affiliates.createdAt,
      confirmedSales: sql<number>`(
        SELECT COUNT(*) FROM coupon_redemptions r
        WHERE r.affiliate_id = ${affiliates.id} AND r.confirmed = true
      )`,
      confirmedEarned: sql<string>`(
        SELECT COALESCE(SUM(r.affiliate_commission), 0) FROM coupon_redemptions r
        WHERE r.affiliate_id = ${affiliates.id} AND r.confirmed = true
      )`,
      pendingEarned: sql<string>`(
        SELECT COALESCE(SUM(r.affiliate_commission), 0) FROM coupon_redemptions r
        WHERE r.affiliate_id = ${affiliates.id} AND r.confirmed = false
      )`,
    })
    .from(affiliates)
    .orderBy(desc(affiliates.createdAt));
  // suppress unused import
  void couponRedemptions;
  return NextResponse.json({ affiliates: rows });
}

// POST /api/affiliates — create.
// Also mints a `staff_accounts` row (role with permission_level='affiliate')
// and links it via `affiliates.staff_account_id` so the new affiliate can
// sign into the affiliate panel. The 16-digit account number is returned
// ONCE in the response, same contract as staff creation.
//
// Pass `createLogin: false` to skip the staff_account (e.g. importing a
// legacy affiliate who doesn't get panel access).
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const name = String(body.name ?? "").trim();
  if (!name || name.length > 100) {
    return NextResponse.json({ error: "name required (max 100 chars)" }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim() || null : null;
  const payoutAddr = typeof body.payoutAddr === "string" ? body.payoutAddr.trim() || null : null;
  const payoutChain = typeof body.payoutChain === "string" ? body.payoutChain.trim() || null : null;
  const commissionPct = body.commissionPct != null && body.commissionPct !== ""
    ? String(body.commissionPct) : null;
  const notes = typeof body.notes === "string" ? body.notes : null;
  const createLogin = body.createLogin !== false;

  // Pick (or create) a role with permission_level='affiliate'. Admin can
  // pass an explicit roleName to use a custom tier (e.g. "silver_affiliate").
  let roleName: string | null = null;
  let plaintextNumber: string | null = null;
  let staffAccountId: string | null = null;

  if (createLogin) {
    const desiredRole = typeof body.roleName === "string" ? body.roleName.trim().toLowerCase() : null;
    let roleRow = desiredRole
      ? (await db.select().from(staffRoles).where(eq(staffRoles.name, desiredRole)).limit(1))[0]
      : (await db.select().from(staffRoles).where(eq(staffRoles.permissionLevel, "affiliate")).limit(1))[0];
    if (desiredRole && roleRow && roleRow.permissionLevel !== "affiliate") {
      return NextResponse.json({ error: `role "${desiredRole}" doesn't have affiliate access` }, { status: 400 });
    }
    if (!roleRow) {
      // No affiliate-tier role exists yet — auto-create "affiliate".
      [roleRow] = await db.insert(staffRoles)
        .values({ name: "affiliate", permissionLevel: "affiliate" })
        .returning();
    }
    roleName = roleRow.name;

    plaintextNumber = generateAccountNumber();
    const [staff] = await db.insert(staffAccounts).values({
      name,
      role: roleName,
      accountNumberHash: hashAccountNumber(plaintextNumber),
      prefix: lastFour(plaintextNumber),
      notes,
    }).returning();
    staffAccountId = staff.id;
  }

  const [row] = await db.insert(affiliates).values({
    name, email, payoutAddr, payoutChain, commissionPct, notes,
    staffAccountId,
  }).returning();

  await logAdminEvent({
    eventType: "affiliate_create",
    entityType: "affiliate",
    entityId: row.id,
    summary: `Created affiliate ${row.name}${commissionPct ? ` (${commissionPct}% commission)` : ""}${createLogin ? ` + login ···· ${plaintextNumber!.slice(-4)}` : ""}`,
    meta: { name, email, commissionPct, staffAccountId, roleName },
  });

  return NextResponse.json({
    ok: true,
    affiliate: row,
    // Plaintext number — show ONCE to the admin so they can hand it off.
    accountNumber: plaintextNumber,
    accountNumberFormatted: plaintextNumber ? formatAccountNumber(plaintextNumber) : null,
  });
}
