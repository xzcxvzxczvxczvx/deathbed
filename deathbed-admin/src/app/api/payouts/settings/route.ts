import { NextResponse } from "next/server";
import { getPayoutSettings, savePayoutSettings, type PayoutSettings, type PayoutCadence } from "@/db/app-settings";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

export async function GET() {
  const s = await getPayoutSettings();
  return NextResponse.json({ settings: s });
}

const SUPPORTED_CHAINS = new Set(["usdt-trc20", "usdt-erc20", "btc", "ltc", "doge", "sol", "eth", "bnb-bsc", "tron"]);

function validate(body: unknown): { ok: true; value: PayoutSettings } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "expected object" };
  const b = body as Record<string, unknown>;

  if (typeof b.autoEnabled !== "boolean") return { ok: false, error: "autoEnabled must be boolean" };
  if (typeof b.minimumUsd !== "number" || b.minimumUsd < 0) return { ok: false, error: "minimumUsd must be a non-negative number" };
  if (!Array.isArray(b.enabledChains)) return { ok: false, error: "enabledChains must be an array" };
  for (const c of b.enabledChains) {
    if (typeof c !== "string" || !SUPPORTED_CHAINS.has(c)) return { ok: false, error: `unknown chain ${c}` };
  }

  let cadence: PayoutCadence;
  const c = b.cadence as Record<string, unknown> | undefined;
  if (c && c.kind === "manual") {
    cadence = { kind: "manual" };
  } else if (c && c.kind === "daily") {
    cadence = { kind: "daily" };
  } else if (c && c.kind === "weekly" && typeof c.dayOfWeek === "number" && c.dayOfWeek >= 0 && c.dayOfWeek <= 6) {
    cadence = { kind: "weekly", dayOfWeek: Math.floor(c.dayOfWeek) };
  } else if (c && c.kind === "monthly" && typeof c.dayOfMonth === "number" && c.dayOfMonth >= 1 && c.dayOfMonth <= 28) {
    cadence = { kind: "monthly", dayOfMonth: Math.floor(c.dayOfMonth) };
  } else if (c && c.kind === "interval" && typeof c.everyMinutes === "number" && c.everyMinutes >= 60) {
    cadence = { kind: "interval", everyMinutes: Math.floor(c.everyMinutes) };
  } else {
    return { ok: false, error: "cadence must be one of: manual | daily | weekly{dayOfWeek 0-6} | monthly{dayOfMonth 1-28} | interval{everyMinutes>=60}" };
  }

  return {
    ok: true,
    value: {
      autoEnabled: b.autoEnabled,
      cadence,
      minimumUsd: b.minimumUsd,
      enabledChains: b.enabledChains as string[],
      lastRunAt: null, // never overwritten via UI; preserved server-side
    },
  };
}

function cadenceLabel(c: PayoutCadence): string {
  switch (c.kind) {
    case "manual": return "manual";
    case "daily": return "daily";
    case "weekly": return `weekly (day ${c.dayOfWeek})`;
    case "monthly": return `monthly (day ${c.dayOfMonth})`;
    case "interval": return `every ${c.everyMinutes}m`;
  }
}

export async function PUT(req: Request) {
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const v = validate(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });

  const existing = await getPayoutSettings();
  const next: PayoutSettings = { ...v.value, lastRunAt: existing.lastRunAt };
  await savePayoutSettings(next);

  await logAdminEvent({
    eventType: "payout_settings_update",
    entityType: "settings",
    summary: `Payouts: auto=${next.autoEnabled}, cadence=${cadenceLabel(next.cadence)}, min=$${next.minimumUsd}, chains=${next.enabledChains.join(",")}`,
    meta: { before: existing, after: next },
  });

  return NextResponse.json({ ok: true, settings: next });
}
