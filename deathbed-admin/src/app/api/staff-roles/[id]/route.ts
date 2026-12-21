import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { staffRoles, staffAccounts } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

const PERMISSION_LEVELS = ["admin", "staff", "affiliate"] as const;
type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const [existing] = await db.select().from(staffRoles).where(eq(staffRoles.id, id)).limit(1);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Either or both fields can be patched.
  const patch: { name?: string; permissionLevel?: PermissionLevel } = {};
  if (typeof body.name === "string") {
    const name = body.name.trim().toLowerCase();
    if (!name || name.length > 40 || !/^[a-z0-9 _-]+$/.test(name)) {
      return NextResponse.json({ error: "bad name" }, { status: 400 });
    }
    if (name !== existing.name) {
      const [dup] = await db.select().from(staffRoles).where(sql`lower(${staffRoles.name}) = ${name}`).limit(1);
      if (dup) return NextResponse.json({ error: "name already in use" }, { status: 409 });
      patch.name = name;
    }
  }
  if (typeof body.permissionLevel === "string") {
    const pl = body.permissionLevel as PermissionLevel;
    if (!PERMISSION_LEVELS.includes(pl)) {
      return NextResponse.json({ error: "permissionLevel must be admin | staff | affiliate" }, { status: 400 });
    }
    if (pl !== existing.permissionLevel) patch.permissionLevel = pl;
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ ok: true, role: existing });

  const [row] = await db.update(staffRoles).set(patch).where(eq(staffRoles.id, id)).returning();

  // Rename cascades to staff_accounts.role (the FK is by name).
  if (patch.name) {
    await db.update(staffAccounts).set({ role: patch.name }).where(eq(staffAccounts.role, existing.name));
  }

  const summary =
    patch.name && patch.permissionLevel
      ? `Renamed role "${existing.name}" → "${row.name}" (${row.permissionLevel})`
      : patch.name
        ? `Renamed role "${existing.name}" → "${row.name}"`
        : `Changed "${existing.name}" access to ${row.permissionLevel}`;
  await logAdminEvent({
    eventType: patch.name ? "role_rename" : "role_permission_change",
    entityType: "staff",
    entityId: row.id,
    summary,
    meta: { roleId: row.id, oldName: existing.name, newName: row.name, oldPermissionLevel: existing.permissionLevel, newPermissionLevel: row.permissionLevel },
  });
  return NextResponse.json({ ok: true, role: row });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [existing] = await db.select().from(staffRoles).where(eq(staffRoles.id, id)).limit(1);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(staffAccounts)
    .where(eq(staffAccounts.role, existing.name));
  if (Number(count) > 0) {
    return NextResponse.json(
      { error: `${count} staff member${Number(count) === 1 ? "" : "s"} still use this role — reassign first.` },
      { status: 409 },
    );
  }
  await db.delete(staffRoles).where(eq(staffRoles.id, id));
  await logAdminEvent({
    eventType: "role_delete",
    entityType: "staff",
    entityId: id,
    summary: `Deleted role "${existing.name}"`,
    meta: { roleId: id, name: existing.name },
  });
  return NextResponse.json({ ok: true });
}
