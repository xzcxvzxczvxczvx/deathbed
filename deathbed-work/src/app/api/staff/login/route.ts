import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts, staffRoles, adminEvents } from "@/db/schema";
import { verifyAccountNumber, lastFour } from "@/db/staff-auth";

export const runtime = "nodejs";

const STAFF_COOKIE = "staff_account";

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
    if (verifyAccountNumber(raw, c.accountNumberHash)) {
      // Work panel accepts admin + staff levels; affiliate accounts are bounced.
      const [role] = await db.select().from(staffRoles).where(eq(staffRoles.name, c.role)).limit(1);
      if (!role || (role.permissionLevel !== "admin" && role.permissionLevel !== "staff")) {
        return NextResponse.json({ error: "This account doesn't have staff access." }, { status: 403 });
      }
      await db.update(staffAccounts).set({ lastSeenAt: new Date() }).where(eq(staffAccounts.id, c.id));
      // Stamp the audit log so the admin can see when staff signed into /work.
      try {
        await db.insert(adminEvents).values({
          eventType: "staff_login",
          entityType: "staff",
          entityId: c.id,
          summary: `${c.name} signed in (work)`,
          meta: { staffId: c.id, staffName: c.name, role: c.role, app: "work" },
        });
      } catch {}
      const res = NextResponse.json({ ok: true, staff: { id: c.id, name: c.name, role: c.role } });
      res.cookies.set(STAFF_COOKIE, c.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 12,
      });
      return res;
    }
  }
  return NextResponse.json({ error: "Number not recognised or account inactive." }, { status: 401 });
}
