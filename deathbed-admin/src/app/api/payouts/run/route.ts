import { NextResponse } from "next/server";
import { runPayouts } from "@/lib/payout-runner";
import { getCurrentStaff } from "@/db/current-staff";

export const runtime = "nodejs";
export const maxDuration = 300;

// Manual trigger from the admin UI. Bypasses cadence + autoEnabled gates,
// so admin can force a run anytime. Other settings (minimum, enabled
// chains) still apply.
export async function POST() {
  const me = await getCurrentStaff();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await runPayouts({ manual: true });
  return NextResponse.json(result);
}
