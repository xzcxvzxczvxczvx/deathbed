import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { productPricing } from "@/db/schema";

export const runtime = "nodejs";

// PUT /api/pricing/:productId — upsert cost / market price for a product.
// Either field may be null to clear. updatedAt is refreshed every write.
export async function PUT(req: Request, { params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  let body: { costPrice?: unknown; marketPrice?: unknown; affiliatePct?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const normalize = (v: unknown): string | null | "skip" => {
    if (v === undefined) return "skip";
    if (v === null || v === "") return null;
    const s = String(v).trim();
    if (!/^\d+(\.\d{1,4})?$/.test(s)) return "skip";
    return s;
  };
  const cost = normalize(body.costPrice);
  const market = normalize(body.marketPrice);
  const affiliate = normalize(body.affiliatePct);
  if (cost === "skip" && market === "skip" && affiliate === "skip") {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const values: Record<string, unknown> = { productId };
  if (cost !== "skip") values.costPrice = cost;
  if (market !== "skip") values.marketPrice = market;
  if (affiliate !== "skip") values.affiliatePct = affiliate;

  const setClause: Record<string, unknown> = { updatedAt: new Date() };
  if (cost !== "skip") setClause.costPrice = cost;
  if (market !== "skip") setClause.marketPrice = market;
  if (affiliate !== "skip") setClause.affiliatePct = affiliate;

  try {
    await db
      .insert(productPricing)
      .values(values as typeof productPricing.$inferInsert)
      .onConflictDoUpdate({ target: productPricing.productId, set: setClause });
    const [row] = await db.select().from(productPricing).where(eq(productPricing.productId, productId));
    return NextResponse.json({ ok: true, pricing: row });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Save failed";
    // FK failure → product id doesn't exist.
    if (/foreign key|violates/i.test(msg)) {
      return NextResponse.json({ error: "Unknown product id" }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// Suppress unused-import warning for sql tag — kept for future use.
void sql;
