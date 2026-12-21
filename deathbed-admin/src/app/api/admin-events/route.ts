import { NextResponse } from "next/server";
import { and, desc, ilike, inArray, or, SQL, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { adminEvents } from "@/db/schema";

export const runtime = "nodejs";

// GET /api/admin-events?q=&type=&staffId=&limit=
//   q       — case-insensitive substring search over summary and meta::text
//   type    — comma-separated event_type filter
//   staffId — only events stamped with this meta.staffId (per-person view)
//   limit   — cap rows returned (default 200, max 1000)
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const typeRaw = url.searchParams.get("type") ?? "";
  const types = typeRaw.split(",").map((s) => s.trim()).filter(Boolean);
  const staffId = (url.searchParams.get("staffId") ?? "").trim();
  const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit") ?? 200)));

  const conds: SQL[] = [];
  if (q) {
    conds.push(or(ilike(adminEvents.summary, `%${q}%`), sql`${adminEvents.meta}::text ILIKE ${`%${q}%`}`)!);
  }
  if (types.length > 0) conds.push(inArray(adminEvents.eventType, types));
  if (staffId) conds.push(sql`${adminEvents.meta}->>'staffId' = ${staffId}`);

  const rows = await db
    .select()
    .from(adminEvents)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(adminEvents.createdAt))
    .limit(limit);
  return NextResponse.json({ events: rows });
}
