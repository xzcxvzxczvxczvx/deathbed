import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { products } from "@/db/schema";

export const runtime = "nodejs";

// PATCH /api/products/:id — partial update of the four fields the inventory
// editor surfaces. Anything else on the row stays untouched. Middleware
// auth gates the request.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let body: { description?: unknown; instructions?: unknown; inStock?: unknown; price?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const update: Record<string, unknown> = {};

  if (body.description !== undefined) {
    if (typeof body.description !== "string") return NextResponse.json({ error: "description must be string" }, { status: 400 });
    if (body.description.length > 4000) return NextResponse.json({ error: "description too long (max 4000)" }, { status: 400 });
    update.description = body.description;
  }
  if (body.instructions !== undefined) {
    if (typeof body.instructions !== "string") return NextResponse.json({ error: "instructions must be string" }, { status: 400 });
    if (body.instructions.length > 4000) return NextResponse.json({ error: "instructions too long (max 4000)" }, { status: 400 });
    update.instructions = body.instructions;
  }
  if (body.inStock !== undefined) {
    if (typeof body.inStock !== "boolean") return NextResponse.json({ error: "inStock must be boolean" }, { status: 400 });
    update.inStock = body.inStock;
  }
  if (body.price !== undefined) {
    const raw = String(body.price).trim();
    if (!/^\d+(\.\d{1,2})?$/.test(raw)) return NextResponse.json({ error: "price must be a positive number with up to 2 decimals" }, { status: 400 });
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 99999) return NextResponse.json({ error: "price out of range" }, { status: 400 });
    update.price = raw;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const [updated] = await db
    .update(products)
    .set(update)
    .where(eq(products.id, id))
    .returning();

  if (!updated) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  return NextResponse.json({ ok: true, product: updated });
}

// DELETE /api/products/:id — refuse if the product has any orders attached
// (FK from order_lines.product_id), so we never break history. To retire a
// product visually, prefer setting inStock=false via PATCH.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const [deleted] = await db.delete(products).where(eq(products.id, id)).returning();
    if (!deleted) return NextResponse.json({ error: "Product not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Delete failed";
    if (/foreign key|violates/i.test(msg)) {
      return NextResponse.json({ error: "Product has orders referencing it — set out-of-stock instead" }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
