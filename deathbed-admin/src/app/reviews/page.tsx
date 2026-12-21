import { desc } from "drizzle-orm";
import { db } from "@/db/client";
import { reviews } from "@/db/schema";
import AppShell from "../AppShell";
import ReviewsTable from "./ReviewsTable";

export const dynamic = "force-dynamic";

export default async function ReviewsHome() {
  const rows = await db.select().from(reviews).orderBy(desc(reviews.createdAt)).limit(300);

  const stats = {
    total: rows.length,
    pending: rows.filter((r) => !r.approved).length,
    approved: rows.filter((r) => r.approved).length,
  };

  return (
    <AppShell title="Reviews">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
        <Stat label="Total" value={stats.total} />
        <Stat label="Pending" value={stats.pending} accent="amber" />
        <Stat label="Approved" value={stats.approved} accent="green" />
      </div>
      <ReviewsTable reviews={rows} />
    </AppShell>
  );
}

function Stat({ label, value, accent }: { label: string; value: string | number; accent?: "amber" | "green" }) {
  const color =
    accent === "amber" ? "text-[#fbbf24]" :
    accent === "green" ? "text-[#4ade80]" :
                          "brand-text";
  return (
    <div className="stat-card">
      <p className="stat-label">{label}</p>
      <p className={`stat-value ${color}`}>{value}</p>
    </div>
  );
}
