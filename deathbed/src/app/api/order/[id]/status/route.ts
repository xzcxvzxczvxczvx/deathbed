import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders } from "@/db/schema";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [o] = await db
    .select({ status: orders.status, paidAt: orders.paidAt, deliveredAt: orders.deliveredAt })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  if (!o) return NextResponse.json({ status: "not_found" }, { status: 404 });
  return NextResponse.json(o);
}
