import { NextResponse } from "next/server";
import { desc, eq, and, isNull, isNotNull } from "drizzle-orm";
import { db } from "@/db/client";
import { staffAccounts, staffPendingEntries, payouts } from "@/db/schema";

export const runtime = "nodejs";

// GET /api/payouts/work — operator view for the Work tab. For every
// active staff member, returns their pay-model config + pending balance
// + manual-entries queue + recent payouts.
//
// Pending calculation:
//   - 'fixed':  payRateUsd if the schedule says they're due today; else 0
//   - 'manual': sum of staffPendingEntries with paidAt IS NULL
//   - 'none':   0 (still listed so admin can configure)
export async function GET() {
  const staff = await db
    .select()
    .from(staffAccounts)
    .where(eq(staffAccounts.active, true))
    .orderBy(desc(staffAccounts.createdAt));

  const allEntries = await db
    .select()
    .from(staffPendingEntries)
    .where(isNull(staffPendingEntries.paidAt));
  const entriesByStaff = new Map<string, typeof allEntries>();
  for (const e of allEntries) {
    const arr = entriesByStaff.get(e.staffAccountId) ?? [];
    arr.push(e);
    entriesByStaff.set(e.staffAccountId, arr);
  }

  const staffPayouts = await db
    .select()
    .from(payouts)
    .where(isNotNull(payouts.staffAccountId));
  const payoutsByStaff = new Map<string, typeof staffPayouts>();
  for (const p of staffPayouts) {
    if (!p.staffAccountId) continue;
    const arr = payoutsByStaff.get(p.staffAccountId) ?? [];
    arr.push(p);
    payoutsByStaff.set(p.staffAccountId, arr);
  }

  const result = staff.map((s) => {
    const entries = (entriesByStaff.get(s.id) ?? []).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    const history = (payoutsByStaff.get(s.id) ?? []).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 10);
    let pendingUsd = 0;
    if (s.payModel === "manual") {
      pendingUsd = entries.reduce((acc, e) => acc + Number(e.amountUsd), 0);
    } else if (s.payModel === "fixed" && s.payRateUsd) {
      // Show the rate as "next scheduled payout" — the runner decides
      // whether today is the day. Useful for the admin to see what
      // the next run will trigger.
      pendingUsd = Number(s.payRateUsd);
    }
    return {
      staff: {
        id: s.id,
        name: s.name,
        role: s.role,
        prefix: s.prefix,
        payoutAddr: s.payoutAddr,
        payoutChain: s.payoutChain,
        payModel: s.payModel,
        payRateUsd: s.payRateUsd,
        payScheduleKind: s.payScheduleKind,
        payScheduleAnchor: s.payScheduleAnchor,
        lastPaidAt: s.lastPaidAt,
      },
      pendingUsd: pendingUsd.toFixed(2),
      pendingEntries: entries.map((e) => ({
        id: e.id, amountUsd: e.amountUsd, reason: e.reason, createdAt: e.createdAt,
      })),
      payoutHistory: history.map((p) => ({
        id: p.id, createdAt: p.createdAt, chain: p.chain, asset: p.asset,
        amountUsd: p.amountUsd, status: p.status, txHash: p.txHash,
      })),
    };
  });

  // Order: staff with pending balance first, then by name.
  result.sort((a, b) => {
    const aPend = Number(a.pendingUsd);
    const bPend = Number(b.pendingUsd);
    if (aPend !== bPend) return bPend - aPend;
    return a.staff.name.localeCompare(b.staff.name);
  });
  // suppress unused
  void and;
  return NextResponse.json({ staff: result });
}
