// Auto-payout runner — invoked by the hourly Vercel cron heartbeat at
// /api/payouts/run-cron, or manually from the admin UI via /api/payouts/run.
//
// Decisions:
// - Idempotent at the redemption level: each coupon_redemption can be in
//   exactly one payout_lines row, enforced by the unique constraint.
// - Per-chain handlers (sendUsdtTrc20, sendUsdtErc20, ...) own the
//   Turnkey signing + broadcast. Currently only USDT-TRC20 is stubbed
//   pending real-money testing; the others throw.
// - We mark `lastRunAt` even on no-op runs so the next heartbeat knows
//   how long to wait.

import { eq, and, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { affiliates, couponRedemptions, payouts, payoutLines, staffAccounts, staffPendingEntries } from "@/db/schema";
import { isDueNow } from "./staff-pay-schedule";
import { getPayoutSettings, savePayoutSettings, type PayoutSettings } from "@/db/app-settings";
import { logAdminEvent } from "@/db/admin-events";

export type RunOutcome = {
  ranAt: string;
  skipped: { reason: string } | null;
  perAffiliate: Array<{
    affiliateId: string;
    affiliateName: string;
    pendingUsd: number;
    chain: string | null;
    status: "sent" | "skipped" | "failed";
    reason?: string;
    payoutId?: string;
    txHash?: string;
  }>;
  perStaff: Array<{
    staffId: string;
    staffName: string;
    pendingUsd: number;
    chain: string | null;
    payModel: string;
    status: "sent" | "skipped" | "failed";
    reason?: string;
    payoutId?: string;
    txHash?: string;
  }>;
};

// "Should we run this heartbeat?" — encodes the auto-enabled toggle and
// the cadence check. Manual runs skip the cadence gate.
//
// All checks are UTC since the Vercel cron heartbeat fires at 00:00 UTC.
// Same-day idempotency uses ISO date string comparison.
function sameUtcDate(a: Date, b: Date) {
  return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
}
function sameUtcMonth(a: Date, b: Date) {
  return a.toISOString().slice(0, 7) === b.toISOString().slice(0, 7);
}
export function shouldRun(s: PayoutSettings, now: Date): { run: boolean; reason?: string } {
  if (!s.autoEnabled) return { run: false, reason: "autoEnabled=false" };
  if (s.cadence.kind === "manual") return { run: false, reason: "cadence=manual" };
  const last = s.lastRunAt ? new Date(s.lastRunAt) : null;

  if (s.cadence.kind === "daily") {
    if (last && sameUtcDate(last, now)) return { run: false, reason: "already ran today (UTC)" };
    return { run: true };
  }
  if (s.cadence.kind === "weekly") {
    if (now.getUTCDay() !== s.cadence.dayOfWeek) return { run: false, reason: `not the configured day-of-week (today=${now.getUTCDay()}, want=${s.cadence.dayOfWeek})` };
    if (last && sameUtcDate(last, now)) return { run: false, reason: "already ran today (UTC)" };
    return { run: true };
  }
  if (s.cadence.kind === "monthly") {
    if (now.getUTCDate() !== s.cadence.dayOfMonth) return { run: false, reason: `not the configured day-of-month (today=${now.getUTCDate()}, want=${s.cadence.dayOfMonth})` };
    if (last && sameUtcMonth(last, now)) return { run: false, reason: "already ran this month (UTC)" };
    return { run: true };
  }
  // interval
  if (!last) return { run: true };
  const elapsedMin = (now.getTime() - last.getTime()) / 60_000;
  if (elapsedMin < s.cadence.everyMinutes) {
    return { run: false, reason: `only ${Math.floor(elapsedMin)}m elapsed, need ${s.cadence.everyMinutes}m` };
  }
  return { run: true };
}

export async function runPayouts({ manual }: { manual: boolean }): Promise<RunOutcome> {
  const now = new Date();
  const settings = await getPayoutSettings();

  if (!manual) {
    const verdict = shouldRun(settings, now);
    if (!verdict.run) {
      return { ranAt: now.toISOString(), skipped: { reason: verdict.reason! }, perAffiliate: [], perStaff: [] };
    }
  }

  // Collect pending balance per affiliate (same logic as /api/payouts GET).
  const confirmed = await db
    .select()
    .from(couponRedemptions)
    .where(and(eq(couponRedemptions.confirmed, true), isNotNull(couponRedemptions.affiliateId)));
  const allLines = await db.select().from(payoutLines);
  const allPayouts = await db.select().from(payouts);
  const livePayoutIds = new Set(allPayouts.filter((p) => p.status !== "failed").map((p) => p.id));
  const paidRedemptionIds = new Set(allLines.filter((l) => livePayoutIds.has(l.payoutId)).map((l) => l.redemptionId));

  const pendingByAff = new Map<string, { redemptionIds: string[]; totalUsd: number }>();
  for (const r of confirmed) {
    if (!r.affiliateId || paidRedemptionIds.has(r.id)) continue;
    const bucket = pendingByAff.get(r.affiliateId) ?? { redemptionIds: [], totalUsd: 0 };
    bucket.redemptionIds.push(r.id);
    bucket.totalUsd += Number(r.affiliateCommission ?? 0);
    pendingByAff.set(r.affiliateId, bucket);
  }

  const allAffs = pendingByAff.size > 0
    ? await db.select().from(affiliates).where(inArray(affiliates.id, Array.from(pendingByAff.keys())))
    : [];

  const perAffiliate: RunOutcome["perAffiliate"] = [];
  for (const aff of allAffs) {
    const bucket = pendingByAff.get(aff.id)!;
    const base = {
      affiliateId: aff.id,
      affiliateName: aff.name,
      pendingUsd: bucket.totalUsd,
      chain: aff.payoutChain,
    };

    if (bucket.totalUsd < settings.minimumUsd) {
      perAffiliate.push({ ...base, status: "skipped", reason: `< $${settings.minimumUsd} minimum` });
      continue;
    }
    if (!aff.payoutChain || !aff.payoutAddr) {
      perAffiliate.push({ ...base, status: "skipped", reason: "no chain/address on file" });
      continue;
    }
    if (!settings.enabledChains.includes(aff.payoutChain)) {
      perAffiliate.push({ ...base, status: "skipped", reason: `chain ${aff.payoutChain} not enabled` });
      continue;
    }

    try {
      const send = await sendForChain(aff.payoutChain, {
        destinationAddr: aff.payoutAddr,
        amountUsd: bucket.totalUsd,
      });
      const [payoutRow] = await db.insert(payouts).values({
        affiliateId: aff.id,
        chain: aff.payoutChain,
        asset: send.asset,
        destinationAddr: aff.payoutAddr,
        amountUsd: bucket.totalUsd.toFixed(2),
        amountNative: send.amountNative,
        method: "turnkey",
        status: "sent",
        turnkeyActivityId: send.turnkeyActivityId,
        txHash: send.txHash,
        sentAt: new Date(),
      }).returning();
      await db.insert(payoutLines).values(
        bucket.redemptionIds.map((rid) => ({
          payoutId: payoutRow.id,
          redemptionId: rid,
          amountUsd: (bucket.totalUsd / bucket.redemptionIds.length).toFixed(2),
        })),
      );
      perAffiliate.push({ ...base, status: "sent", payoutId: payoutRow.id, txHash: send.txHash });
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      perAffiliate.push({ ...base, status: "failed", reason });
    }
  }

  // ── Staff payouts ──────────────────────────────────────────────
  const perStaff: RunOutcome["perStaff"] = [];
  const activeStaff = await db.select().from(staffAccounts).where(eq(staffAccounts.active, true));

  // Per staff we may send TWO payouts: one for their fixed schedule, one
  // for their manual queue (incl. payroll-queued entries). They go as
  // separate payout rows so the audit trail is clean.
  async function sendOne(staff: typeof activeStaff[number], pendingUsd: number, source: "fixed" | "manual", entryIdsToDrain: string[]) {
    const base = {
      staffId: staff.id,
      staffName: staff.name,
      chain: staff.payoutChain,
      payModel: source === "fixed" ? "fixed" : "manual",
    };
    if (pendingUsd < settings.minimumUsd) {
      perStaff.push({ ...base, pendingUsd, status: "skipped", reason: `< $${settings.minimumUsd} minimum` });
      return;
    }
    if (!staff.payoutChain || !staff.payoutAddr) {
      perStaff.push({ ...base, pendingUsd, status: "skipped", reason: "no chain/address on file" });
      return;
    }
    if (!settings.enabledChains.includes(staff.payoutChain)) {
      perStaff.push({ ...base, pendingUsd, status: "skipped", reason: `chain ${staff.payoutChain} not enabled` });
      return;
    }
    try {
      const send = await sendForChain(staff.payoutChain, { destinationAddr: staff.payoutAddr, amountUsd: pendingUsd });
      const [payoutRow] = await db.insert(payouts).values({
        staffAccountId: staff.id,
        chain: staff.payoutChain,
        asset: send.asset,
        destinationAddr: staff.payoutAddr,
        amountUsd: pendingUsd.toFixed(2),
        amountNative: send.amountNative,
        method: "turnkey",
        status: "sent",
        turnkeyActivityId: send.turnkeyActivityId,
        txHash: send.txHash,
        sentAt: new Date(),
      }).returning();
      if (entryIdsToDrain.length > 0) {
        await db.update(staffPendingEntries)
          .set({ paidAt: new Date(), payoutId: payoutRow.id })
          .where(inArray(staffPendingEntries.id, entryIdsToDrain));
      }
      if (source === "fixed") {
        await db.update(staffAccounts).set({ lastPaidAt: new Date() }).where(eq(staffAccounts.id, staff.id));
      }
      perStaff.push({ ...base, pendingUsd, status: "sent", payoutId: payoutRow.id, txHash: send.txHash });
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      perStaff.push({ ...base, pendingUsd, status: "failed", reason });
    }
  }

  for (const staff of activeStaff) {
    if (staff.payModel === "none") continue;

    // Fixed-schedule branch (only fires on the configured day).
    if (staff.payModel === "fixed" && staff.payRateUsd && staff.payScheduleKind) {
      const due = isDueNow(
        { kind: staff.payScheduleKind as "weekly" | "biweekly" | "monthly" | "semimonthly", anchor: staff.payScheduleAnchor },
        staff.lastPaidAt,
        now,
      );
      if (manual || due) {
        await sendOne(staff, Number(staff.payRateUsd), "fixed", []);
      }
    }

    // Manual-queue branch — runs for EVERY staff member regardless of model.
    // Lets payroll Apply queue bonus entries for fixed-salary employees.
    const entries = await db
      .select()
      .from(staffPendingEntries)
      .where(and(eq(staffPendingEntries.staffAccountId, staff.id), isNull(staffPendingEntries.paidAt)));
    if (entries.length > 0) {
      const totalUsd = entries.reduce((acc, e) => acc + Number(e.amountUsd), 0);
      await sendOne(staff, totalUsd, "manual", entries.map((e) => e.id));
    }
  }

  await savePayoutSettings({ ...settings, lastRunAt: now.toISOString() });
  await logAdminEvent({
    eventType: "payout_run",
    entityType: "settings",
    summary: `Auto-payout run (${manual ? "manual" : "cron"}) — affiliates: ${perAffiliate.filter((p) => p.status === "sent").length} sent / ${perAffiliate.filter((p) => p.status === "failed").length} failed; work: ${perStaff.filter((p) => p.status === "sent").length} sent / ${perStaff.filter((p) => p.status === "failed").length} failed`,
    meta: { manual, perAffiliate, perStaff },
  });
  void sql;
  return { ranAt: now.toISOString(), skipped: null, perAffiliate, perStaff };
}

// ── Per-chain send dispatchers ─────────────────────────────────

type SendResult = { asset: string; amountNative: string; txHash: string; turnkeyActivityId: string | null };

async function sendForChain(chain: string, args: { destinationAddr: string; amountUsd: number }): Promise<SendResult> {
  switch (chain) {
    case "usdt-trc20": return sendUsdtTrc20(args);
    case "usdt-erc20": return sendUsdtErc20(args);
    case "bnb-bsc":    return sendUsdtBep20(args); // BSC chain → USDT-BEP20 stablecoin send
    case "tron":       return sendTrx(args);
    case "eth":        return sendEth(args);
    case "sol":        return sendSol(args);
    case "btc":        return sendBtc(args);
    case "ltc":        return sendLtc(args);
    case "doge":       return sendDoge(args);
    default: throw new Error(`chain ${chain} not implemented`);
  }
}

// USDT-TRC20 signing lives in lib/tron.ts. Real-money code path — relies
// on the Turnkey hot wallet existing + having a TRX balance for gas +
// a USDT balance for the actual transfer. The runner catches failures
// per-affiliate, so a misconfigured chain doesn't break the whole run.
import { sendUsdtTrc20, sendTrx } from "./tron";
import { sendUsdtErc20, sendUsdtBep20, sendEth, sendBnb } from "./evm";
import { sendSol } from "./sol";
import { sendBtc, sendLtc, sendDoge } from "./utxo";
