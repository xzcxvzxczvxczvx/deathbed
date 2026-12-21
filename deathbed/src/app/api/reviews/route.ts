import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { reviews } from "@/db/schema";

export const runtime = "nodejs";

// GET /api/reviews — list approved reviews, newest first.
export async function GET() {
  const rows = await db
    .select({
      id: reviews.id,
      product: reviews.product,
      stars: reviews.stars,
      body: reviews.body,
      createdAt: reviews.createdAt,
    })
    .from(reviews)
    .where(eq(reviews.approved, true))
    .orderBy(desc(reviews.createdAt))
    .limit(100);
  return NextResponse.json({ reviews: rows });
}

// POST /api/reviews — submit a review. Stored as approved=false (pending moderation).
export async function POST(req: Request) {
  let body: unknown;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const b = body as {
    product?: unknown;
    stars?: unknown;
    body?: unknown;
    customerEmail?: unknown;
  };

  const product = typeof b.product === "string" ? b.product.trim() : "";
  const stars = typeof b.stars === "number" ? Math.round(b.stars) : NaN;
  const text = typeof b.body === "string" ? b.body.trim() : "";
  const email = typeof b.customerEmail === "string" ? b.customerEmail.trim() : null;

  if (!product || product.length > 120) {
    return NextResponse.json({ error: "Product name required (max 120 chars)." }, { status: 400 });
  }
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return NextResponse.json({ error: "Stars must be 1–5." }, { status: 400 });
  }
  if (!text || text.length > 2000) {
    return NextResponse.json({ error: "Review body required (max 2000 chars)." }, { status: 400 });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Invalid email." }, { status: 400 });
  }

  const [row] = await db
    .insert(reviews)
    .values({ product, stars, body: text, customerEmail: email || null })
    .returning({ id: reviews.id });

  return NextResponse.json({ id: row.id, status: "pending" }, { status: 201 });
}
