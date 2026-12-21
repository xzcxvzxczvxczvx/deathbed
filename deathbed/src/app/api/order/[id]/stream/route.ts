import { eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, products, orderLines } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Item = {
  name: string;
  quantity: number;
  price: number;
  deliverables?: string[];
  fulfillmentStatus?: string;
  boostFrom?: string | null;
  boostTo?: string | null;
  boostMode?: string | null;
  boostAddons?: string[] | null;
};
type UserInput = { key: string; label: string; value: string };

const INPUT_LABELS: Record<string, string> = {
  "server-invite": "Discord server invite",
  "game-username": "Game username",
  "discord-username": "Discord username (duo partner)",
};

// Multi-unit keys are stored as "server-invite-3"; strip the trailing
// "-<digits>" to find the base label, and return the index for display.
function parseInputKey(rawKey: string): { baseKey: string; index: number | null } {
  const m = rawKey.match(/^(.*?)-(\d{1,3})$/);
  if (m && INPUT_LABELS[m[1]]) {
    return { baseKey: m[1], index: parseInt(m[2], 10) };
  }
  return { baseKey: rawKey, index: null };
}
type Snapshot = {
  id: string;
  productId: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  deliverable: string | null;
  cryptoTx: string | null;
  payCurrency: string | null;
  payAmount: string | null;
  productName: string;
  amount: string;
  currency: string;
  paidAt: string | null;
  deliveredAt: string | null;
  instructions: string | null;
  items: Item[];
  customerEmail: string | null;
  userInputs: UserInput[];
  isTestOrder: boolean;
  couponCode: string | null;
  discountApplied: string | null;
};

async function snapshot(orderId: string): Promise<Snapshot | null> {
  const [row] = await db
    .select({
      o: orders,
      instructions: products.instructions,
    })
    .from(orders)
    .leftJoin(products, eq(products.id, orders.productId))
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!row) return null;
  const o = row.o;

  // Prefer order_lines (new schema). Fall back to legacy cart-in-notes
  // parsing, then a single-item fallback from the order row itself.
  let items: Item[] = [];
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId));
  console.log("[sse-snapshot]", orderId, "lines:", lines.length, lines.map((l) => `${l.productName}×${l.quantity}`));
  if (lines.length > 0) {
    items = lines.map((l) => ({
      name: l.productName,
      quantity: l.quantity,
      price: Number(l.unitPrice),
      deliverables: Array.isArray(l.deliverables) ? (l.deliverables as string[]) : [],
      fulfillmentStatus: l.fulfillmentStatus,
      boostFrom: l.boostFrom,
      boostTo: l.boostTo,
      boostMode: l.boostMode,
      boostAddons: Array.isArray(l.boostAddons) ? (l.boostAddons as string[]) : null,
    }));
  }
  try {
    if (items.length > 0) throw new Error("skip-legacy");
    if (o.notes) {
      const parsed = JSON.parse(o.notes);
      const cart: Array<{ productId?: string; quantity?: number }> | undefined = parsed?.cart;
      if (Array.isArray(cart) && cart.length > 0) {
        const ids = Array.from(new Set(cart.map((c) => c.productId).filter((x): x is string => !!x)));
        const rows = ids.length
          ? await db
              .select({ id: products.id, name: products.name, price: products.price })
              .from(products)
              .where(inArray(products.id, ids))
          : [];
        const nameById = new Map(rows.map((r) => [r.id, r.name]));
        const priceById = new Map(rows.map((r) => [r.id, Number(r.price)]));
        items = cart
          .filter((c) => c.productId && (c.quantity ?? 0) > 0)
          .map((c) => ({
            name: nameById.get(c.productId!) ?? o.productName,
            quantity: c.quantity!,
            price: priceById.get(c.productId!) ?? 0,
          }));
      }
    }
  } catch { /* notes wasn't JSON, fall through */ }
  if (items.length === 0) {
    // Parse a "quantity: N" tag from notes if present (set by test-mode buys
    // with cart quantity > 1) so the receipt shows Nx instead of 1x.
    let qty = 1;
    const qm = (o.notes ?? "").match(/quantity:\s*(\d{1,3})/i);
    if (qm) qty = Math.max(1, parseInt(qm[1], 10));
    // Strip "× N" suffix from the display name so it isn't repeated alongside Nx.
    const displayName = o.productName.replace(/\s*[×x]\s*\d{1,3}\s*$/i, "");
    items = [{ name: displayName, quantity: qty, price: qty > 0 ? Number(o.amount) / qty : Number(o.amount) }];
  }

  // Parse "key: value | key: value" notes into structured user-entered inputs.
  // (Cart orders store JSON in notes — we already filter those above; only the
  // pipe-delimited string notes from /api/checkout/crypto are picked up here.)
  const userInputs: UserInput[] = [];
  if (o.notes && !o.notes.startsWith("{")) {
    for (const chunk of o.notes.split(" | ")) {
      const m = chunk.match(/^([a-z][a-z0-9-]*):\s*(.+)$/i);
      if (!m) continue;
      const key = m[1];
      const value = m[2].trim();
      // Hide bookkeeping keys (quantity is already shown as Nx on the receipt).
      if (key === "quantity") continue;
      const { baseKey, index } = parseInputKey(key);
      const baseLabel = INPUT_LABELS[baseKey] ?? baseKey.replace(/-/g, " ");
      const label = index !== null ? `${baseLabel} #${index}` : baseLabel;
      if (value) userInputs.push({ key, label, value });
    }
  }

  return {
    id: o.id,
    productId: o.productId,
    paymentStatus: o.paymentStatus,
    fulfillmentStatus: o.fulfillmentStatus,
    deliverable: o.deliverable,
    cryptoTx: o.cryptoTx,
    payCurrency: o.payCurrency,
    payAmount: o.payAmount,
    productName: o.productName,
    amount: o.amount,
    currency: o.currency,
    paidAt: o.paidAt?.toISOString() ?? null,
    deliveredAt: o.deliveredAt?.toISOString() ?? null,
    instructions: row.instructions ?? null,
    items,
    customerEmail: o.customerEmail,
    userInputs,
    isTestOrder: o.productId === "test-checkout" || (o.notes ?? "").includes("test-mode-order"),
    // Coupon snapshot — receipt shows pre-discount total struck through
    // when the order was paid with a coupon.
    couponCode: o.couponCode,
    discountApplied: o.discountApplied,
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // Validate UUID-ish to avoid silly DB hits.
  if (!/^[0-9a-f-]{30,40}$/i.test(id)) {
    return new Response("Not found", { status: 404 });
  }

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (event: string, data: unknown) => {
        controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      // Initial push.
      let last = await snapshot(id);
      if (!last) {
        send("error", { error: "not_found" });
        controller.close();
        return;
      }
      send("snapshot", last);

      // Poll the DB every 3s and only emit on change. Light load and survives
      // serverless redeploys gracefully — fallback to polling under the hood,
      // but the client sees a normal SSE feed.
      let alive = true;
      const interval = setInterval(async () => {
        if (!alive) return;
        const next = await snapshot(id);
        if (!next) return;
        const changed =
          next.paymentStatus !== last?.paymentStatus ||
          next.fulfillmentStatus !== last?.fulfillmentStatus ||
          next.deliverable !== last?.deliverable ||
          next.cryptoTx !== last?.cryptoTx;
        if (changed) {
          send("snapshot", next);
          last = next;
        } else {
          // Heartbeat so proxies don't close the connection.
          controller.enqueue(enc.encode(`: heartbeat\n\n`));
        }
        // Once terminal, close out — no point streaming forever.
        if (
          (next.paymentStatus === "confirmed" && next.fulfillmentStatus === "fulfilled") ||
          next.paymentStatus === "failed" ||
          next.paymentStatus === "expired" ||
          next.paymentStatus === "refunded"
        ) {
          // Send a final snapshot then close shortly after so the client receives it.
          setTimeout(() => {
            alive = false;
            clearInterval(interval);
            controller.close();
          }, 1500);
        }
      }, 3000);

      // 10 minute max — clients can reconnect.
      setTimeout(() => {
        alive = false;
        clearInterval(interval);
        try { controller.close(); } catch {}
      }, 10 * 60 * 1000);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
