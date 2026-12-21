import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { categories } from "@/db/schema";

export const runtime = "nodejs";

// PATCH /api/categories/:id — partial update of name / sortOrder / color.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: { name?: unknown; sortOrder?: unknown; color?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const update: Record<string, unknown> = {};
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 100) {
      return NextResponse.json({ error: "name required (max 100 chars)" }, { status: 400 });
    }
    update.name = body.name.trim();
  }
  if (body.sortOrder !== undefined) {
    if (typeof body.sortOrder !== "number" || !Number.isFinite(body.sortOrder)) {
      return NextResponse.json({ error: "sortOrder must be a number" }, { status: 400 });
    }
    update.sortOrder = Math.round(body.sortOrder);
  }
  if (body.color !== undefined) {
    if (body.color === null || body.color === "") update.color = null;
    else if (typeof body.color !== "string") return NextResponse.json({ error: "color must be string or null" }, { status: 400 });
    else update.color = body.color.trim();
  }
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const [row] = await db.update(categories).set(update).where(eq(categories.id, id)).returning();
  if (!row) return NextResponse.json({ error: "Category not found" }, { status: 404 });
  return NextResponse.json({ ok: true, category: row });
}

// DELETE — refuses when products are still attached to the category.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const [row] = await db.delete(categories).where(eq(categories.id, id)).returning();
    if (!row) return NextResponse.json({ error: "Category not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Delete failed";
    if (/foreign key|violates/i.test(msg)) {
      return NextResponse.json({ error: "Category has products in it — move or delete those first" }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
