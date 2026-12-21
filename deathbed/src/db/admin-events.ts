// Append-only audit log helper (shared physical table with the admin app).
// Shop writes "redemption" events here when coupons are used and confirmed;
// the admin app writes CRUD events for coupons / affiliates.
import { db } from "@/db/client";
import { adminEvents } from "@/db/schema";

export type AdminEventInput = {
  eventType: string;
  entityType: "coupon" | "affiliate" | "redemption";
  entityId?: string | null;
  summary: string;
  meta?: Record<string, unknown>;
};

export async function logAdminEvent(e: AdminEventInput): Promise<void> {
  try {
    await db.insert(adminEvents).values({
      eventType: e.eventType,
      entityType: e.entityType,
      entityId: e.entityId ?? null,
      summary: e.summary,
      meta: e.meta ?? {},
    });
  } catch (err) {
    console.error("[admin-events] log failed:", err);
  }
}
