import { NextResponse } from "next/server";
import { desc, eq, and, gte, lte } from "drizzle-orm";
import { db } from "@/db/client";
import { payrollPeriods, payrollAllocations, orders, couponRedemptions, staffAccounts } from "@/db/schema";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// GET /api/payouts/payroll — list all periods (draft + applied), with
// per-period allocations bundled so the UI doesn't need to fan out.
export async function GET() {
  const periods = await db.select().from(payrollPeriods).orderBy(desc(payrollPeriods.endDate));
  const allocations = await db.select().from(payrollAllocations);
  const allocsByPeriod = new Map<string, typeof allocations>();
  for (const a of allocations) {
    const arr = allocsByPeriod.get(a.periodId) ?? [];
    arr.push(a);
    allocsByPeriod.set(a.periodId, arr);
  }
  const result = periods.map((p) => ({ ...p, allocations: allocsByPeriod.get(p.id) ?? [] }));
  return NextResponse.json({ periods: result });
}

// POST /api/payouts/payroll — create a new draft period. Body: { startDate, endDate, label? }.
// On create we snapshot revenue + affiliate cost for the window so they
// stay stable even if more orders confirm later (which would shift the
// math). Admin can re-snapshot via PATCH if they want.
export async function POST(req: Request) {
  let body: { startDate?: string; endDate?: string; label?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const start = body.startDate ? new Date(body.startDate) : null;
  const end = body.endDate ? new Date(body.endDate) : null;
  if (!start || !end || isNaN(+start) || isNaN(+end) || start >= end) {
    return NextResponse.json({ error: "startDate < endDate required (ISO strings)" }, { status: 400 });
  }
  const label = (body.label ?? `Pay period ending ${end.toISOString().slice(0, 10)}`).slice(0, 100);

  const { revenueUsd, affiliateCostUsd } = await snapshotForWindow(start, end);

  // Default allocation rows: one per active staff member, mode='fixed', value=0.
  // Admin then edits values in the UI; computedUsd stays 0 until apply time.
  const activeStaff = await db.select().from(staffAccounts).where(eq(staffAccounts.active, true));

  const [period] = await db.insert(payrollPeriods).values({
    label,
    startDate: start,
    endDate: end,
    status: "draft",
    revenueUsd: revenueUsd.toFixed(2),
    affiliateCostUsd: affiliateCostUsd.toFixed(2),
  }).returning();

  if (activeStaff.length > 0) {
    await db.insert(payrollAllocations).values(
      activeStaff.map((s) => ({
        periodId: period.id,
        staffAccountId: s.id,
        mode: "fixed",
        value: "0",
        computedUsd: "0",
      })),
    );
  }

  await logAdminEvent({
    eventType: "payroll_period_create",
    entityType: "settings",
    summary: `Created payroll period "${period.label}" (rev $${revenueUsd.toFixed(2)}, affiliates $${affiliateCostUsd.toFixed(2)})`,
    meta: { periodId: period.id, revenueUsd, affiliateCostUsd },
  });

  // Return the full period with allocations so the UI can render immediately.
  const allocations = await db.select().from(payrollAllocations).where(eq(payrollAllocations.periodId, period.id));
  return NextResponse.json({ period: { ...period, allocations } });
}

// Sum paid orders in [start, end). Affiliate cost = sum of
// affiliate_commission for confirmed redemptions whose order_created_at
// falls in the same window.
async function snapshotForWindow(start: Date, end: Date): Promise<{ revenueUsd: number; affiliateCostUsd: number }> {
  const paidOrders = await db
    .select({ amount: orders.amount })
    .from(orders)
    .where(and(eq(orders.paymentStatus, "confirmed"), gte(orders.createdAt, start), lte(orders.createdAt, end)));
  const revenueUsd = paidOrders.reduce((acc, o) => acc + Number(o.amount), 0);

  const confirmed = await db
    .select({ commission: couponRedemptions.affiliateCommission })
    .from(couponRedemptions)
    .where(and(eq(couponRedemptions.confirmed, true), gte(couponRedemptions.createdAt, start), lte(couponRedemptions.createdAt, end)));
  const affiliateCostUsd = confirmed.reduce((acc, r) => acc + Number(r.commission ?? 0), 0);

  return { revenueUsd, affiliateCostUsd };
}
