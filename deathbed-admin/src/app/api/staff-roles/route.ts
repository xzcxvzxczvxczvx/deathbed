import { NextResponse } from "next/server";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { staffRoles } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

const PERMISSION_LEVELS = ["admin", "staff", "affiliate"] as const;
type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

export async function GET() {
  const rows = await db.select().from(staffRoles).orderBy(asc(staffRoles.name));
  return NextResponse.json({ roles: rows });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const name = String(body.name ?? "").trim().toLowerCase();
  if (!name || name.length > 40 || !/^[a-z0-9 _-]+$/.test(name)) {
    return NextResponse.json({ error: "name must be 1-40 chars, lowercase letters / digits / space / _ / -" }, { status: 400 });
  }
  const permissionLevel = String(body.permissionLevel ?? "staff") as PermissionLevel;
  if (!PERMISSION_LEVELS.includes(permissionLevel)) {
    return NextResponse.json({ error: "permissionLevel must be admin | staff | affiliate" }, { status: 400 });
  }
  const [dup] = await db.select().from(staffRoles).where(sql`lower(${staffRoles.name}) = ${name}`).limit(1);
  if (dup) return NextResponse.json({ error: "role already exists" }, { status: 409 });
  const [row] = await db.insert(staffRoles).values({ name, permissionLevel }).returning();
  await logAdminEvent({
    eventType: "role_create",
    entityType: "staff",
    entityId: row.id,
    summary: `Created role "${row.name}" (${permissionLevel})`,
    meta: { roleId: row.id, name, permissionLevel },
  });
  return NextResponse.json({ ok: true, role: row });
}
