import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { staffAccounts } from "@/db/schema";

export const runtime = "nodejs";

export async function GET() {
  if (process.env.MOCK_DB) {
    const [row] = await db.select().from(staffAccounts).limit(1);
    if (!row) return NextResponse.json({ staff: null }, { status: 401 });
    return NextResponse.json({ staff: { id: row.id, name: row.name, role: row.role } });
  }
  const id = (await cookies()).get("staff_account")?.value;
  if (!id) return NextResponse.json({ staff: null }, { status: 401 });
  const [row] = await db.select().from(staffAccounts).where(eq(staffAccounts.id, id)).limit(1);
  if (!row || !row.active) return NextResponse.json({ staff: null }, { status: 401 });
  return NextResponse.json({ staff: { id: row.id, name: row.name, role: row.role } });
}
