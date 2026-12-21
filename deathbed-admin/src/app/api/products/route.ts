import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { products } from "@/db/schema";

export const runtime = "nodejs";

// POST /api/products — create a new product row. Slug-style id required so
// the shop URLs stay readable. Description/instructions/image/duration tag
// are optional and patchable later via PATCH /api/products/:id.
export async function POST(req: Request) {
  let body: {
    id?: unknown;
    name?: unknown;
    price?: unknown;
    categoryId?: unknown;
    currency?: unknown;
    description?: unknown;
    instructions?: unknown;
    imageUrl?: unknown;
    durationTag?: unknown;
    originalPrice?: unknown;
    inStock?: unknown;
    sortOrder?: unknown;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const priceRaw = body.price != null ? String(body.price).trim() : "";
  const categoryId = typeof body.categoryId === "string" ? body.categoryId.trim() : "";

  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(id)) {
    return NextResponse.json({ error: "id must be a slug — lowercase letters, digits, dashes, 2-60 chars" }, { status: 400 });
  }
  if (!name || name.length > 200) {
    return NextResponse.json({ error: "name required (max 200 chars)" }, { status: 400 });
  }
  if (!/^\d+(\.\d{1,2})?$/.test(priceRaw)) {
    return NextResponse.json({ error: "price must be a positive number with up to 2 decimals" }, { status: 400 });
  }
  if (!categoryId) {
    return NextResponse.json({ error: "categoryId required" }, { status: 400 });
  }

  const values: Record<string, unknown> = {
    id,
    name,
    price: priceRaw,
    categoryId,
    currency: typeof body.currency === "string" && body.currency.trim() ? body.currency.trim().toUpperCase() : "USD",
    inStock: typeof body.inStock === "boolean" ? body.inStock : true,
  };
  if (typeof body.description === "string") values.description = body.description.slice(0, 4000);
  if (typeof body.instructions === "string") values.instructions = body.instructions.slice(0, 4000);
  if (typeof body.imageUrl === "string" && body.imageUrl.trim()) values.imageUrl = body.imageUrl.trim();
  if (typeof body.durationTag === "string" && body.durationTag.trim()) values.durationTag = body.durationTag.trim();
  if (body.originalPrice != null && /^\d+(\.\d{1,2})?$/.test(String(body.originalPrice))) {
    values.originalPrice = String(body.originalPrice);
  }
  if (typeof body.sortOrder === "number" && Number.isFinite(body.sortOrder)) {
    values.sortOrder = Math.round(body.sortOrder);
  }

  try {
    const [row] = await db.insert(products).values(values as typeof products.$inferInsert).returning();
    return NextResponse.json({ ok: true, product: row }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Insert failed";
    // Most common failure: duplicate id (unique pk).
    if (/duplicate|unique/i.test(msg)) {
      return NextResponse.json({ error: "A product with that id already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
