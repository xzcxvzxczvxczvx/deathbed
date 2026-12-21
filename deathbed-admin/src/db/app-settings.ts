// Typed accessors over the `private.app_settings` key/value store.
// Add new settings by extending the union below — the helpers stay generic.
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { appSettings } from "@/db/schema";

// Calendar-based cadence. All runs fire at the daily cron tick (00:00 UTC
// on Vercel Hobby), so cadence picks the *day* to fire on.
// - manual:  never auto-fires (admin must hit "Run now")
// - daily:   every day at 00:00 UTC
// - weekly:  only on the specified day-of-week (0=Sun..6=Sat) at 00:00 UTC
// - monthly: only on the specified day-of-month (1..28) at 00:00 UTC.
//            Capped at 28 so it works in February without skipping a month.
// - interval: legacy "every N days since last run" — kept for power users.
export type PayoutCadence =
  | { kind: "manual" }
  | { kind: "daily" }
  | { kind: "weekly"; dayOfWeek: number }
  | { kind: "monthly"; dayOfMonth: number }
  | { kind: "interval"; everyMinutes: number };

export type PayoutSettings = {
  autoEnabled: boolean;
  cadence: PayoutCadence;
  minimumUsd: number;
  enabledChains: string[];   // ['usdt-trc20', ...]
  lastRunAt: string | null;  // ISO
};

export const DEFAULT_PAYOUT_SETTINGS: PayoutSettings = {
  autoEnabled: false,
  cadence: { kind: "manual" },
  minimumUsd: 10,
  enabledChains: ["usdt-trc20"],
  lastRunAt: null,
};

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1);
  if (!row) return fallback;
  return row.value as T;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  await db
    .insert(appSettings)
    .values({ key, value: value as unknown as object, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: value as unknown as object, updatedAt: new Date() } });
}

export const PAYOUT_SETTINGS_KEY = "payouts.config";

export async function getPayoutSettings(): Promise<PayoutSettings> {
  return getSetting<PayoutSettings>(PAYOUT_SETTINGS_KEY, DEFAULT_PAYOUT_SETTINGS);
}

export async function savePayoutSettings(s: PayoutSettings): Promise<void> {
  await setSetting(PAYOUT_SETTINGS_KEY, s);
}
