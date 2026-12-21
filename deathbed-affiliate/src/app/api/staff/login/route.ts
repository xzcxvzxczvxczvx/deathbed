import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts, staffRoles, affiliates } from "@/db/schema";
import { verifyAccountNumber, lastFour } from "@/db/staff-auth";

export const runtime = "nodejs";

const STAFF_COOKIE = "staff_account";

// Affiliate-panel login. Only staff_accounts rows with role='affiliate' AND
// a linked affiliates row may sign in here — staff/admin/owner numbers are
// rejected even if otherwise valid. Same hash check as the other apps.
export async function POST(req: Request) {
  let body: { accountNumber?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const raw = String(body.accountNumber ?? "").replace(/\D/g, "");
  if (raw.length !== 16) {
    return NextResponse.json({ error: "Account number must be 16 digits." }, { status: 400 });
  }
  const tail = lastFour(raw);
  const candidates = await db.select().from(staffAccounts).where(eq(staffAccounts.prefix, tail));
  for (const c of candidates) {
    if (!c.active) continue;
    if (!verifyAccountNumber(raw, c.accountNumberHash)) continue;
    // Affiliate panel is gated to roles with permission_level='affiliate'.
    const [role] = await db.select().from(staffRoles).where(eq(staffRoles.name, c.role)).limit(1);
    if (!role || role.permissionLevel !== "affiliate") {
      return NextResponse.json({ error: "This account doesn't have affiliate access." }, { status: 403 });
    }
    const [aff] = await db.select().from(affiliates).where(eq(affiliates.staffAccountId, c.id)).limit(1);
    if (!aff) {
      return NextResponse.json({ error: "Affiliate profile not yet linked. Contact admin." }, { status: 403 });
    }
    await db.update(staffAccounts).set({ lastSeenAt: new Date() }).where(eq(staffAccounts.id, c.id));
    const res = NextResponse.json({ ok: true, staff: { id: c.id, name: c.name, role: c.role } });
    res.cookies.set(STAFF_COOKIE, c.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30-day session
    });
    return res;
  }
  return NextResponse.json({ error: "Number not recognised or account inactive." }, { status: 401 });
}
