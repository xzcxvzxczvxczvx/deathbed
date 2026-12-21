import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string") {
    const v = body.name.trim();
    if (!v) return NextResponse.json({ error: "name required" }, { status: 400 });
    patch.name = v;
  }
  if (typeof body.role === "string") {
    const { staffRoles } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const [roleRow] = await db.select().from(staffRoles).where(eq(staffRoles.name, body.role)).limit(1);
    if (!roleRow) return NextResponse.json({ error: `role "${body.role}" not in roles list` }, { status: 400 });
    patch.role = body.role;
  }
  if (typeof body.active === "boolean") patch.active = body.active;
  if (body.notes !== undefined) patch.notes = body.notes ? String(body.notes) : null;

  // Payout / pay-model fields. Validated separately because they involve
  // a small state machine: payModel='fixed' requires rate + schedule,
  // 'manual' clears them, 'none' clears everything.
  const SUPPORTED_CHAINS = new Set(["usdt-trc20", "usdt-erc20", "btc", "ltc", "doge", "sol", "eth", "bnb-bsc", "tron"]);
  if (body.payoutAddr !== undefined) patch.payoutAddr = body.payoutAddr ? String(body.payoutAddr).trim() : null;
  if (body.payoutChain !== undefined) {
    const v = body.payoutChain ? String(body.payoutChain) : null;
    if (v && !SUPPORTED_CHAINS.has(v)) return NextResponse.json({ error: "unknown chain" }, { status: 400 });
    patch.payoutChain = v;
  }
  if (body.payModel !== undefined) {
    const v = String(body.payModel);
    if (!["none", "fixed", "manual"].includes(v)) return NextResponse.json({ error: "payModel must be none|fixed|manual" }, { status: 400 });
    patch.payModel = v;
    if (v !== "fixed") {
      // Clear fixed-only fields so they don't ghost-fire later.
      patch.payRateUsd = null;
      patch.payScheduleKind = null;
      patch.payScheduleAnchor = null;
    }
  }
  if (body.payRateUsd !== undefined) {
    const v = body.payRateUsd;
    patch.payRateUsd = v == null || v === "" ? null : String(Number(v).toFixed(2));
  }
  if (body.payScheduleKind !== undefined) {
    const v = body.payScheduleKind ? String(body.payScheduleKind) : null;
    if (v && !["weekly", "biweekly", "monthly", "semimonthly"].includes(v)) {
      return NextResponse.json({ error: "payScheduleKind must be weekly|biweekly|monthly|semimonthly" }, { status: 400 });
    }
    patch.payScheduleKind = v;
  }
  if (body.payScheduleAnchor !== undefined) {
    const v = body.payScheduleAnchor;
    patch.payScheduleAnchor = v == null || v === "" ? null : Math.floor(Number(v));
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }
  const [row] = await db.update(staffAccounts).set(patch).where(eq(staffAccounts.id, id)).returning();
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  await logAdminEvent({
    eventType: "staff_update",
    entityType: "staff",
    entityId: row.id,
    summary: `Updated staff ${row.name} — ${Object.keys(patch).join(", ")}`,
    meta: { staffId: row.id, patch },
  });
  return NextResponse.json({ ok: true, staff: row });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Soft-delete: deactivate. We never hard-delete a staff row because the
  // activity log + redemption history can reference it.
  const { id } = await params;
  const [row] = await db.update(staffAccounts).set({ active: false }).where(eq(staffAccounts.id, id)).returning();
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  await logAdminEvent({
    eventType: "staff_deactivate",
    entityType: "staff",
    entityId: row.id,
    summary: `Deactivated staff ${row.name}`,
    meta: { staffId: row.id, staffName: row.name },
  });
  return NextResponse.json({ ok: true });
}
