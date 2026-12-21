import { NextResponse } from "next/server";
import { getCurrentAffiliate } from "@/db/current-affiliate";

export const runtime = "nodejs";

export async function GET() {
  const me = await getCurrentAffiliate();
  if (!me) return NextResponse.json({ staff: null }, { status: 401 });
  return NextResponse.json({ staff: { id: me.staffId, name: me.staffName, role: "affiliate" } });
}
