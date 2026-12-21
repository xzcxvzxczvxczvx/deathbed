// Tiny helper for append-only audit logging. Used by the coupons/affiliates
// admin routes so every create/update/delete leaves a row in admin_events.
import { db } from "@/db/client";
import { adminEvents } from "@/db/schema";

export type AdminEventInput = {
  eventType: string;
  entityType: "coupon" | "affiliate" | "redemption" | "staff" | "order" | "review" | "settings" | "wallet";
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
    // Logging failures must never break the underlying mutation.
    console.error("[admin-events] log failed:", err);
  }
}
