// Calendar-based "is staff X due to be paid today?" check for the fixed
// pay model. Runs in UTC since the cron heartbeat fires at 00:00 UTC.
//
// Rules:
// - weekly:      fire on the configured day-of-week, once per week
// - biweekly:    fire on the configured day-of-week, but only if it's been ≥ 13 days since lastPaidAt (handles odd weeks)
// - monthly:     fire on the configured day-of-month, once per month
// - semimonthly: fire on the 1st AND 15th, once per half-month
//
// Idempotency uses lastPaidAt — never fires twice on the same UTC date.

export type FixedSchedule = {
  kind: "weekly" | "biweekly" | "monthly" | "semimonthly";
  anchor: number | null;  // dow (0-6) for weekly/biweekly, dom (1-28) for monthly, ignored for semimonthly
};

function sameUtcDate(a: Date, b: Date) {
  return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
}
function sameUtcMonth(a: Date, b: Date) {
  return a.toISOString().slice(0, 7) === b.toISOString().slice(0, 7);
}

export function isDueNow(s: FixedSchedule, lastPaidAt: Date | null, now: Date): boolean {
  // Same-day idempotency for every schedule kind.
  if (lastPaidAt && sameUtcDate(lastPaidAt, now)) return false;

  const dow = now.getUTCDay();
  const dom = now.getUTCDate();

  switch (s.kind) {
    case "weekly":
      return dow === (s.anchor ?? 1);
    case "biweekly": {
      if (dow !== (s.anchor ?? 1)) return false;
      if (!lastPaidAt) return true;
      const days = Math.floor((now.getTime() - lastPaidAt.getTime()) / 86400000);
      return days >= 13;
    }
    case "monthly": {
      if (dom !== (s.anchor ?? 1)) return false;
      if (lastPaidAt && sameUtcMonth(lastPaidAt, now)) return false;
      return true;
    }
    case "semimonthly": {
      if (dom !== 1 && dom !== 15) return false;
      // First-of-month and 15th are different "halves" — only block re-fires
      // within the same half. Comparing days lastPaidAt was in the same half:
      if (!lastPaidAt) return true;
      const lastDom = lastPaidAt.getUTCDate();
      const lastHalf = lastDom < 15 ? "early" : "late";
      const thisHalf = dom < 15 ? "early" : "late";
      if (sameUtcMonth(lastPaidAt, now) && lastHalf === thisHalf) return false;
      return true;
    }
  }
}
