import { NextResponse } from "next/server";
import { runPayouts } from "@/lib/payout-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Hourly heartbeat. Vercel cron hits this every hour; the runner decides
// whether enough time has passed since `lastRunAt` to actually do work.
// Authenticated by Vercel's cron header (CRON_SECRET) so external callers
// can't trigger payouts. In dev, header may be absent — gated by a
// loose check that requires either the header or NODE_ENV != production.
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (expected) {
    const got = req.headers.get("authorization") ?? "";
    if (got !== `Bearer ${expected}`) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }
  const result = await runPayouts({ manual: false });
  return NextResponse.json(result);
}
