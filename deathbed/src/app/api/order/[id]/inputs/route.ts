import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders } from "@/db/schema";

export const runtime = "nodejs";

// Updates a single user-entered input (server-invite, game-username, etc) on
// the order's `notes` field. Order UUID is the access control. Refuses once
// the order has moved past awaiting_payment.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let body: { key?: unknown; value?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }

  const key = typeof body.key === "string" ? body.key.trim() : "";
  const value = typeof body.value === "string" ? body.value.trim() : "";
  if (!key || !/^[a-z][a-z0-9-]*$/.test(key)) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }
  if (value.length > 500) {
    return NextResponse.json({ error: "Value too long" }, { status: 400 });
  }

  // Per-key shape validation matching what checkout enforces.
  // Multi-unit keys are stored numbered (server-invite-2); strip "-N" for
  // validation so the rules apply per-slot.
  const baseKey = key.replace(/-\d{1,3}$/, "");
  if (baseKey === "server-invite") {
    const ok = /^(https?:\/\/)?(www\.)?(discord\.gg|discord\.com\/invite|dsc\.gg)\/[A-Za-z0-9\-]+/i.test(value);
    if (!ok) return NextResponse.json({ error: "Invalid Discord invite" }, { status: 400 });
  }
  if (baseKey === "game-username" && value.length < 3) {
    return NextResponse.json({ error: "Game username too short" }, { status: 400 });
  }
  if (baseKey === "discord-username" && value.length < 2) {
    return NextResponse.json({ error: "Discord username too short" }, { status: 400 });
  }

  const [existing] = await db
    .select({ notes: orders.notes, fulfillmentStatus: orders.fulfillmentStatus })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (existing.fulfillmentStatus !== "awaiting_payment") {
    return NextResponse.json({ error: "Order is already processing — locked" }, { status: 409 });
  }

  // Re-serialize notes preserving every other key/tag.
  const raw = existing.notes || "";
  if (raw.startsWith("{")) {
    // Cart-shaped notes (JSON) don't have user inputs — refuse.
    return NextResponse.json({ error: "Cart orders don't support input edits" }, { status: 400 });
  }
  const parts = raw.split(" | ").filter(Boolean);
  const updatedParts: string[] = [];
  let touched = false;
  for (const chunk of parts) {
    const m = chunk.match(/^([a-z][a-z0-9-]*):\s*(.+)$/i);
    if (m && m[1] === key) {
      updatedParts.push(`${key}: ${value}`);
      touched = true;
    } else {
      updatedParts.push(chunk);
    }
  }
  if (!touched) updatedParts.push(`${key}: ${value}`);
  const nextNotes = updatedParts.join(" | ");

  await db.update(orders).set({ notes: nextNotes }).where(eq(orders.id, id));
  return NextResponse.json({ ok: true, key, value });
}
