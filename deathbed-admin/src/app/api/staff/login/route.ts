import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts, staffRoles } from "@/db/schema";
import { verifyAccountNumber, lastFour } from "@/db/staff-auth";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

const STAFF_COOKIE = "staff_account";
// Lookups are O(active staff). With <100 rows this is fine; we hash-check each
// row's stored salt+pepper hash against the input. We could narrow by last-4
// first but the user types the full number anyway.
export async function POST(req: Request) {
  let body: { accountNumber?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const raw = String(body.accountNumber ?? "").replace(/\D/g, "");
  if (raw.length !== 16) {
    return NextResponse.json({ error: "Account number must be 16 digits." }, { status: 400 });
  }
  const tail = lastFour(raw);
  // Pre-filter by prefix to keep verify count tiny, but never trust the
  // prefix alone — only the hash check decides.
  const candidates = await db.select().from(staffAccounts).where(eq(staffAccounts.prefix, tail));
  for (const c of candidates) {
    if (!c.active) continue;
    if (verifyAccountNumber(raw, c.accountNumberHash)) {
      // Admin panel is gated to roles with permission_level='admin'. Staff
      // and affiliate roles cannot sign in here even with a valid number.
      const [role] = await db.select().from(staffRoles).where(eq(staffRoles.name, c.role)).limit(1);
      if (!role || role.permissionLevel !== "admin") {
        return NextResponse.json({ error: "This account doesn't have admin access." }, { status: 403 });
      }
      await db.update(staffAccounts).set({ lastSeenAt: new Date() }).where(eq(staffAccounts.id, c.id));
      await logAdminEvent({
        eventType: "staff_login",
        entityType: "staff",
        entityId: c.id,
        summary: `${c.name} signed in (admin)`,
        meta: { staffId: c.id, staffName: c.name, role: c.role, app: "admin" },
      });
      const res = NextResponse.json({ ok: true, staff: { id: c.id, name: c.name, role: c.role } });
      res.cookies.set(STAFF_COOKIE, c.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 12,  // 12-hour session
      });
      return res;
    }
  }
  return NextResponse.json({ error: "Number not recognised or account inactive." }, { status: 401 });
}
