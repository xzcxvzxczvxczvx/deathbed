import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { productPricing } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/pricing — full pricing table for the Revenue book to hydrate.
export async function GET() {
  const rows = await db.select().from(productPricing);
  return NextResponse.json({ pricing: rows });
}
