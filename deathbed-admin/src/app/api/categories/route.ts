import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { categories } from "@/db/schema";

export const runtime = "nodejs";

// POST /api/categories — create a new top-level shop category. `id` is a
// slug used in shop URLs and the category-pick state; `name` is the
// display label. `sortOrder` controls position in the tab row.
export async function POST(req: Request) {
  let body: { id?: unknown; name?: unknown; sortOrder?: unknown; color?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(id)) {
    return NextResponse.json({ error: "id must be a slug — lowercase letters, digits, dashes" }, { status: 400 });
  }
  if (!name || name.length > 100) {
    return NextResponse.json({ error: "name required (max 100 chars)" }, { status: 400 });
  }

  const values: Record<string, unknown> = { id, name };
  if (typeof body.sortOrder === "number" && Number.isFinite(body.sortOrder)) {
    values.sortOrder = Math.round(body.sortOrder);
  }
  if (typeof body.color === "string" && body.color.trim()) {
    values.color = body.color.trim();
  }

  try {
    const [row] = await db.insert(categories).values(values as typeof categories.$inferInsert).returning();
    return NextResponse.json({ ok: true, category: row }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Insert failed";
    if (/duplicate|unique/i.test(msg)) {
      return NextResponse.json({ error: "A category with that id already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
