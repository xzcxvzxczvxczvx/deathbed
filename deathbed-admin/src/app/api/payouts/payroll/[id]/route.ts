import { NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { payrollPeriods, payrollAllocations, staffPendingEntries, staffAccounts } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// PATCH /api/payouts/payroll/[id]
//   { allocations: [{ id, mode, value }] }  → updates draft allocations
//   { apply: true }                         → finalises the period: computes
//                                             USD per row, inserts staff_pending_entries,
//                                             flips status to 'applied'.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: { allocations?: Array<{ id: string; mode?: string; value?: number | string }>; apply?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, id)).limit(1);
  if (!period) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (period.status === "applied") return NextResponse.json({ error: "already applied" }, { status: 409 });

  if (Array.isArray(body.allocations)) {
    for (const a of body.allocations) {
      if (!a.id) continue;
      const mode = a.mode === "percent" ? "percent" : "fixed";
      const value = Number(a.value);
      if (!Number.isFinite(value) || value < 0) continue;
      await db.update(payrollAllocations)
        .set({ mode, value: value.toFixed(2) })
        .where(eq(payrollAllocations.id, a.id));
    }
  }

  if (body.apply === true) {
    // Compute USD per allocation, snapshot it into computedUsd, then
    // queue one staff_pending_entry per allocation > 0.
    const allocs = await db.select().from(payrollAllocations).where(eq(payrollAllocations.periodId, id));
    const leftover = Number(period.revenueUsd) - Number(period.affiliateCostUsd);
    const computations = allocs.map((a) => {
      const v = Number(a.value);
      const usd = a.mode === "percent" ? (leftover * v) / 100 : v;
      return { allocId: a.id, staffAccountId: a.staffAccountId, usd: Math.max(0, Math.round(usd * 100) / 100) };
    });
    const total = computations.reduce((acc, c) => acc + c.usd, 0);
    if (total > leftover + 0.01) {
      return NextResponse.json({ error: `total allocations ($${total.toFixed(2)}) exceed leftover ($${leftover.toFixed(2)})` }, { status: 400 });
    }
    // Snapshot computedUsd back onto the rows.
    for (const c of computations) {
      await db.update(payrollAllocations).set({ computedUsd: c.usd.toFixed(2) }).where(eq(payrollAllocations.id, c.allocId));
    }
    // Queue staff_pending_entries for any non-zero allocation.
    const nonzero = computations.filter((c) => c.usd > 0);
    if (nonzero.length > 0) {
      await db.insert(staffPendingEntries).values(
        nonzero.map((c) => ({
          staffAccountId: c.staffAccountId,
          amountUsd: c.usd.toFixed(2),
          reason: `Payroll: ${period.label}`,
        })),
      );
    }
    await db.update(payrollPeriods).set({ status: "applied", appliedAt: new Date() }).where(eq(payrollPeriods.id, id));
    await logAdminEvent({
      eventType: "payroll_period_apply",
      entityType: "settings",
      summary: `Applied payroll "${period.label}" — $${total.toFixed(2)} queued across ${nonzero.length} staff`,
      meta: { periodId: id, total, computations },
    });
    void inArray; void staffAccounts;
  }

  const fresh = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, id)).limit(1);
  const allocations = await db.select().from(payrollAllocations).where(eq(payrollAllocations.periodId, id));
  return NextResponse.json({ period: { ...fresh[0], allocations } });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [period] = await db.select().from(payrollPeriods).where(eq(payrollPeriods.id, id)).limit(1);
  if (!period) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (period.status === "applied") return NextResponse.json({ error: "cannot delete an applied period" }, { status: 409 });
  await db.delete(payrollPeriods).where(eq(payrollPeriods.id, id));
  await logAdminEvent({
    eventType: "payroll_period_delete",
    entityType: "settings",
    summary: `Deleted draft payroll "${period.label}"`,
    meta: { periodId: id },
  });
  return NextResponse.json({ ok: true });
}
