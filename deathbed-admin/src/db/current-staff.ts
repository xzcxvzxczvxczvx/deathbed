// Tiny helper for server routes to look up who's currently signed in via
// the staff_account cookie. Returns { id, name } or null. Routes that
// log activity events should call this and stamp the event's meta so the
// per-staff performance dashboard can attribute the action.
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts } from "@/db/schema";

export async function getCurrentStaff(): Promise<{ id: string; name: string; role: string } | null> {
  const id = (await cookies()).get("staff_account")?.value;
  if (!id) return null;
  const [row] = await db.select().from(staffAccounts).where(eq(staffAccounts.id, id)).limit(1);
  if (!row || !row.active) return null;
  return { id: row.id, name: row.name, role: row.role };
}
