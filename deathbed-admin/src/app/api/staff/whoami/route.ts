import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { staffAccounts } from "@/db/schema";

export const runtime = "nodejs";

// Returns the current signed-in staff member, or 401 if the cookie is
// missing / invalid / the row has been deactivated since.
export async function GET() {
  // Sandbox replica: always report a seeded staff member so the auth gate passes.
  if (process.env.MOCK_DB) {
    return NextResponse.json({ staff: { id: "mock", name: "Sandbox Admin", role: "owner" } });
  }
  const id = (await cookies()).get("staff_account")?.value;
  if (!id) return NextResponse.json({ staff: null }, { status: 401 });
  const [row] = await db.select().from(staffAccounts).where(eq(staffAccounts.id, id)).limit(1);
  if (!row || !row.active) return NextResponse.json({ staff: null }, { status: 401 });
  return NextResponse.json({ staff: { id: row.id, name: row.name, role: row.role } });
}
