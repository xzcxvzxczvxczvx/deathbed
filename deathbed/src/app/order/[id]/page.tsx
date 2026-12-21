import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { orders } from "@/db/schema";
import { withRetry } from "@/db/retry";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [o] = await withRetry(() => db.select().from(orders).where(eq(orders.id, id)).limit(1));
  if (!o) notFound();

  const statusColor =
    o.status === "delivered" ? "text-[#4ade80] border-green-500/25 bg-green-500/15" :
    o.status === "paid"      ? "text-[var(--primary)] border-[rgb(152_200_237/0.25)] bg-[rgb(152_200_237/0.12)]" :
    o.status === "failed"    ? "text-[#f87171] border-red-500/25 bg-red-500/15" :
                                "text-[#fbbf24] border-amber-500/25 bg-amber-500/15";

  return (
    <div className="max-w-[800px] mx-auto px-4 md:px-6 lg:px-8 py-6">
      <nav className="navbar">
        <div className="nav-inner">
          <Link href="/" className="nav-brand brand-text">deathbed</Link>
          <div className="nav-links">
            <Link href="/#products" className="nav-link">Shop</Link>
          </div>
        </div>
      </nav>

      <div className="py-8 flex flex-col gap-6">
        <h1 className="text-3xl font-extrabold">Order <span className="brand-text">#{o.id.slice(0, 8)}</span></h1>

        <div className="bg-[var(--bg-3)] border border-[var(--border-2)] rounded-2xl p-6 flex flex-col gap-3">
          <Row label="Status">
            <span className={`text-xs font-bold uppercase tracking-wider px-2 py-1 rounded border ${statusColor}`}>{o.status}</span>
          </Row>
          <Row label="Product">{o.productName}</Row>
          <Row label="Amount">${o.amount} {o.currency}</Row>
          <Row label="Email">{o.customerEmail}</Row>
          <Row label="Placed">{new Date(o.createdAt).toLocaleString()}</Row>

          {o.deliverable && (
            <div className="mt-4 p-4 bg-[var(--bg-2)] border border-[var(--primary)]/40 rounded-lg">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)] mb-2">Your Deliverable</p>
              <code className="text-sm break-all">{o.deliverable}</code>
            </div>
          )}

          {o.status === "pending" && (
            <p className="text-sm text-[var(--text-muted)] mt-2">
              Waiting for payment to confirm. Once confirmed your deliverable will appear here. This page auto-updates — feel free to bookmark it.
            </p>
          )}
          {o.status === "paid" && !o.deliverable && (
            <p className="text-sm text-[var(--text-muted)] mt-2">
              Payment confirmed. Your deliverable is being prepared and will appear here shortly. You'll also receive an email.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-sm text-[var(--text-muted)]">{label}</span>
      <span className="text-sm font-semibold">{children}</span>
    </div>
  );
}
