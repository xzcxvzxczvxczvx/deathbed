import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts, staffRoles, affiliates } from "@/db/schema";

// Resolves the staff_account cookie → affiliates row. Returns null if not
// signed in, the staff row is inactive, the role isn't 'affiliate', or no
// affiliates row is linked to this staff account.
export async function getCurrentAffiliate(): Promise<
  | { staffId: string; staffName: string; affiliateId: string; affiliate: typeof affiliates.$inferSelect }
  | null
> {
  if (process.env.MOCK_DB) {
    const [aff] = await db.select().from(affiliates).limit(1);
    if (!aff) return null;
    return { staffId: "stf-sandbox", staffName: aff.name, affiliateId: aff.id, affiliate: aff };
  }
  const id = (await cookies()).get("staff_account")?.value;
  if (!id) return null;
  const [staff] = await db.select().from(staffAccounts).where(eq(staffAccounts.id, id)).limit(1);
  if (!staff || !staff.active) return null;
  const [role] = await db.select().from(staffRoles).where(eq(staffRoles.name, staff.role)).limit(1);
  if (!role || role.permissionLevel !== "affiliate") return null;
  const [aff] = await db.select().from(affiliates).where(eq(affiliates.staffAccountId, staff.id)).limit(1);
  if (!aff) return null;
  return { staffId: staff.id, staffName: staff.name, affiliateId: aff.id, affiliate: aff };
}
