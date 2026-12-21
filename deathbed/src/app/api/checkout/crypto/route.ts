import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { orders, products, orderLines } from "@/db/schema";
import { validateCoupon, applyAndRecord } from "@/db/coupons";

export const runtime = "nodejs";
export const maxDuration = 30;

// ── Server-side boost pricing (DO NOT trust client amount) ──
const VAL_RANKS = ["Iron","Bronze","Silver","Gold","Platinum","Diamond","Ascendant","Immortal"] as const;
type ValRank = (typeof VAL_RANKS)[number];
const VAL_PRICES: Record<ValRank, [number, number, number]> = {
  Iron: [6, 6, 6], Bronze: [6, 6, 6], Silver: [6, 6, 6], Gold: [6, 6, 6],
  Platinum: [6.25, 7.5, 9], Diamond: [11, 13.5, 16.5],
  Ascendant: [20, 24.5, 29.5], Immortal: [35.5, 42.5, 50],
};
const VAL_ADDONS: Record<string, number> = { live: 0.15, balanced: 0.10, express: 0.25 };

function valorantCost(from: string, to: string, mode: string, addons: string[]): number | null {
  const [fR, fD] = from.split(" ");
  const [tR, tD] = to.split(" ");
  if (!VAL_RANKS.includes(fR as ValRank) || !VAL_RANKS.includes(tR as ValRank)) return null;
  const fi = VAL_RANKS.indexOf(fR as ValRank) * 3 + (Number(fD) - 1);
  const ti = VAL_RANKS.indexOf(tR as ValRank) * 3 + (Number(tD) - 1);
  if (ti <= fi) return null;
  let base = 0;
  for (let i = fi; i < ti; i++) {
    const r = VAL_RANKS[Math.floor(i / 3)];
    base += VAL_PRICES[r][i % 3];
  }
  const modeMult = mode === "solo" ? 0.85 : 1;
  const addonMult = 1 + addons.reduce((s, a) => s + (VAL_ADDONS[a] ?? 0), 0);
  return base * modeMult * addonMult;
}

const RIV_RANKS = ["Bronze","Silver","Gold","Platinum","Diamond","Grandmaster","Celestial"] as const;
type RivRank = (typeof RIV_RANKS)[number];
const RIV_PRICES: Record<RivRank, [number, number, number]> = {
  Bronze: [1.51, 1.66, 1.86], Silver: [1.86, 2.05, 2.29], Gold: [2.39, 2.62, 2.94],
  Platinum: [4.02, 4.42, 4.95], Diamond: [9.52, 10.47, 11.74],
  Grandmaster: [14.88, 16.37, 18.36], Celestial: [36.16, 39.78, 44.60],
};
const RIV_ETERNITY_IDX = RIV_RANKS.length * 3;

function rivalsIndex(r: string, d: string | undefined): number | null {
  if (r === "Eternity") return RIV_ETERNITY_IDX;
  if (!RIV_RANKS.includes(r as RivRank)) return null;
  const n = Number(d);
  if (!(n >= 1 && n <= 3)) return null;
  return RIV_RANKS.indexOf(r as RivRank) * 3 + (3 - n);
}

// Normalize one-or-many for an input that can arrive as a single string or
// an array. Returns `null` if the field is missing entirely so caller can
// distinguish "user didn't supply" from "user supplied empty".
function toList(single: string | undefined, many: string[] | undefined, qty: number): string[] | null {
  if (Array.isArray(many) && many.length > 0) {
    return many.slice(0, qty).map((s) => String(s ?? "").trim());
  }
  if (typeof single === "string" && single.trim()) {
    // Single value applies to all units (fine when qty=1; for qty>1 the
    // client should be sending an array, but we don't hard-fail to keep
    // older clients working).
    return new Array(qty).fill(single.trim());
  }
  return null;
}

// Build pipe-delimited notes lines for per-unit data. qty=1 emits the
// legacy un-numbered key; qty>1 emits "key-1: …", "key-2: …" so the SSE
// reader picks them up as separate userInputs on the order page.
function notesFor(key: string, values: string[] | null, qty: number): string[] {
  if (!values || values.length === 0) return [];
  if (qty === 1) return values[0] ? [`${key}: ${values[0]}`] : [];
  return values.flatMap((v, i) => (v ? [`${key}-${i + 1}: ${v}`] : []));
}

// Rivals shares the same mode + addon shape as Valorant. Defaults preserve
// the pre-addons behavior (duo, no addons).
const RIV_ADDONS: Record<string, number> = { live: 0.15, balanced: 0.10, express: 0.25 };
function rivalsCost(from: string, to: string, mode: string = "duo", addons: string[] = []): number | null {
  const fp = from.split(" "); const tp = to.split(" ");
  const fi = rivalsIndex(fp[0], fp[1]);
  const ti = rivalsIndex(tp[0], tp[1]);
  if (fi === null || ti === null || ti <= fi) return null;
  let base = 0;
  for (let k = fi; k < ti; k++) {
    if (k >= RIV_ETERNITY_IDX) break;
    base += RIV_PRICES[RIV_RANKS[Math.floor(k / 3)]][k % 3];
  }
  const modeMult = mode === "solo" ? 0.85 : 1;
  const addonMult = 1 + addons.reduce((s, a) => s + (RIV_ADDONS[a] ?? 0), 0);
  return base * modeMult * addonMult;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      productId?: string;
      email?: string;
      payCurrency?: string;
      serverInvite?: string;
      serverInvites?: string[];
      gameUsername?: string;
      gameUsernames?: string[];
      discordUsername?: string;
      discordUsernames?: string[];
      quantity?: number;
      testMode?: boolean;
      couponCode?: string;
      boost?: {
        game: "valorant" | "rivals";
        from: string;
        to: string;
        mode?: string;
        addons?: string[];
      };
    };
    const {
      productId, email, payCurrency, boost,
      serverInvite, serverInvites,
      gameUsername, gameUsernames,
      discordUsername, discordUsernames,
      quantity, testMode, couponCode,
    } = body;
    const isTestMode = testMode === true && process.env.NODE_ENV !== "production";

    if (!productId || !payCurrency) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const [p] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!p) return NextResponse.json({ error: "Product not found" }, { status: 404 });
    if (!p.inStock) return NextResponse.json({ error: "Out of stock" }, { status: 409 });

    // Resolve qty + unit price ONCE so the test-mode and real-mode branches
    // can't drift. For game-boosting we ignore p.price entirely and use the
    // boost calculator; for everything else we use p.price.
    const qty = Number.isFinite(quantity) && quantity! >= 1 && quantity! <= 99
      ? Math.floor(quantity!)
      : 1;
    let unitPrice: number;
    let boostDescription: string | null = null;
    if (p.categoryId === "game-boosting") {
      if (!boost) return NextResponse.json({ error: "Boost details required" }, { status: 400 });
      const computed =
        boost.game === "valorant"
          ? valorantCost(boost.from, boost.to, boost.mode ?? "duo", boost.addons ?? [])
          : boost.game === "rivals"
          ? rivalsCost(boost.from, boost.to, boost.mode ?? "duo", boost.addons ?? [])
          : null;
      if (computed === null || computed <= 0) {
        return NextResponse.json({ error: "Invalid boost selection" }, { status: 400 });
      }
      unitPrice = Math.round(computed * 100) / 100;
      boostDescription = `${boost.from} → ${boost.to}${boost.mode ? ` (${boost.mode})` : ""}`;
    } else {
      unitPrice = Math.round(Number(p.price) * 100) / 100;
    }
    const subtotal = Math.round(unitPrice * qty * 100) / 100;

    // Coupon: server is authoritative on the discount. If the code is bad
    // we 400 — don't silently drop it, the user explicitly applied it.
    const couponValidation = couponCode
      ? await validateCoupon(couponCode, subtotal)
      : null;
    if (couponCode && couponValidation && !couponValidation.valid) {
      return NextResponse.json({ error: couponValidation.reason }, { status: 400 });
    }
    const chargeAmount =
      couponValidation && couponValidation.valid
        ? couponValidation.finalTotal
        : subtotal;

    // ── Test harness: dev-only short-circuit. Triggers for the dedicated
    // test-checkout product OR for ANY product when the global Test Mode
    // toggle is on (NEXT_PUBLIC_TEST_MODE_AVAILABLE / NODE_ENV !== prod).
    // Inserts a real order row tagged as a test with the product's real
    // name + fields, returns mock payment fields so BuyButton's QR screen
    // renders normally. Customer clicks "I have sent the payment" to land
    // on /shop/[id] and walk the SSE-backed status pipeline.
    if (p.id === "test-checkout" || isTestMode) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json({ error: "Not available" }, { status: 404 });
      }
      const invites = toList(serverInvite, serverInvites, qty);
      const usernames = toList(gameUsername, gameUsernames, qty);
      const discords = toList(discordUsername, discordUsernames, qty);
      const noteParts: string[] = [
        ...notesFor("server-invite", invites, qty),
        ...notesFor("game-username", usernames, qty),
        ...notesFor("discord-username", discords, qty),
      ];
      if (qty > 1) noteParts.push(`quantity: ${qty}`);
      noteParts.push("test-mode-order");
      const totalForTest = chargeAmount.toFixed(2);
      const baseName = boostDescription ? `${p.name} ${boostDescription}` : p.name;
      const testProductName = qty > 1 ? `${baseName} × ${qty}` : baseName;
      const [testOrder] = await db
        .insert(orders)
        .values({
          customerEmail: email || null,
          productId: p.id,
          productName: testProductName,
          amount: totalForTest,
          currency: p.currency,
          status: "pending",
          paymentMethod: "nowpayments",
          payCurrency: payCurrency.toLowerCase(),
          paymentId: `test-${Date.now()}`,
          paymentStatus: "waiting",
          fulfillmentStatus: "awaiting_payment",
          fulfillmentEvents: [
            { stage: "test:created", at: new Date().toISOString(), by: "test-harness" },
          ],
          notes: noteParts.join(" | "),
        })
        .returning();

      // Insert the corresponding order_line for the new schema.
      console.log("[test-checkout] order created:", testOrder.id, "qty:", qty, "product:", p.name);
      await db.insert(orderLines).values({
        orderId: testOrder.id,
        productId: p.id,
        productName: boostDescription ? `${p.name} ${boostDescription}` : p.name,
        quantity: qty,
        unitPrice: unitPrice.toFixed(2),
        boostFrom: boost?.from ?? null,
        boostTo: boost?.to ?? null,
        boostMode: boost?.mode ?? null,
        boostAddons: boost?.addons ?? null,
      });
      console.log("[test-checkout] order_line inserted for", testOrder.id);

      if (couponValidation && couponValidation.valid) {
        await applyAndRecord({
          validation: couponValidation,
          orderId: testOrder.id,
          customerEmail: email || null,
        });
      }

      return NextResponse.json({
        orderId: testOrder.id,
        payAddress: "bc1qtest0000000000000000000000000000testxyz",
        payAmount: 0.00001234,
        payCurrency: payCurrency.toLowerCase(),
        paymentId: `test-${testOrder.id.slice(0, 8)}`,
        expiresAt: null,
      });
    }

    // Per-unit inputs. qty units => qty invites / qty usernames / qty discords.
    const inviteRegex = /^(https?:\/\/)?(www\.)?(discord\.gg|discord\.com\/invite|dsc\.gg)\/[A-Za-z0-9\-]+/i;
    let invitesForOrder: string[] | null = null;
    if (p.categoryId === "server-boosts") {
      const list = toList(serverInvite, serverInvites, qty);
      if (!list || list.length < qty || list.some((v) => !inviteRegex.test(v))) {
        return NextResponse.json(
          { error: qty > 1
              ? `A valid Discord server invite is required for each of the ${qty} units.`
              : "A valid Discord server invite link is required for server boost orders." },
          { status: 400 },
        );
      }
      invitesForOrder = list;
    }

    let usernamesForOrder: string[] | null = null;
    let discordsForOrder: string[] | null = null;
    if (p.categoryId === "game-boosting") {
      const list = toList(gameUsername, gameUsernames, qty);
      if (!list || list.length < qty || list.some((u) => u.length < 3)) {
        return NextResponse.json(
          { error: qty > 1
              ? `An in-game username is required for each of the ${qty} accounts.`
              : "Your in-game username is required for boost orders." },
          { status: 400 },
        );
      }
      usernamesForOrder = list.map((u) => u.slice(0, 80));

      // Duo mode requires a Discord handle per unit so the booster can DM
      // the customer to party up. Same rule for valorant and rivals.
      if (boost?.mode === "duo") {
        const dList = toList(discordUsername, discordUsernames, qty);
        if (!dList || dList.length < qty || dList.some((d) => d.length < 2)) {
          return NextResponse.json(
            { error: qty > 1
                ? `A Discord username is required for each of the ${qty} duo boost units.`
                : "A Discord username is required for duo boost orders." },
            { status: 400 },
          );
        }
        discordsForOrder = dList.map((d) => d.slice(0, 80));
      }
    }

    const baseName = boostDescription ? `${p.name} ${boostDescription}` : p.name;
    const orderDescription = qty > 1 ? `${baseName} × ${qty}` : baseName;

    const apiKey = process.env.NOWPAYMENTS_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "Payments not configured" }, { status: 500 });

    // Local pending order
    const [order] = await db
      .insert(orders)
      .values({
        customerEmail: email || null,
        productId: p.id,
        productName: orderDescription,
        amount: String(chargeAmount),
        currency: p.currency,
        status: "pending",
        paymentMethod: "nowpayments",
        payCurrency: payCurrency.toLowerCase(),
        notes: [
          ...notesFor("server-invite", invitesForOrder, qty),
          ...notesFor("game-username", usernamesForOrder, qty),
          ...notesFor("discord-username", discordsForOrder, qty),
          qty > 1 ? `quantity: ${qty}` : null,
        ].filter(Boolean).join(" | ") || null,
      })
      .returning();

    // Order line for fulfillment per the new schema. unitPrice is the
    // pre-quantity price; total is order.amount.
    await db.insert(orderLines).values({
      orderId: order.id,
      productId: p.id,
      productName: baseName,
      quantity: qty,
      unitPrice: unitPrice.toFixed(2),
      boostFrom: boost?.from ?? null,
      boostTo: boost?.to ?? null,
      boostMode: boost?.mode ?? null,
      boostAddons: boost?.addons ?? null,
    });

    if (couponValidation && couponValidation.valid) {
      await applyAndRecord({
        validation: couponValidation,
        orderId: order.id,
        customerEmail: email || null,
      });
    }

    const origin = req.headers.get("origin") || `https://${req.headers.get("host")}`;
    const npRes = await fetch("https://api.nowpayments.io/v1/payment", {
      method: "POST",
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        price_amount: chargeAmount,
        price_currency: p.currency.toLowerCase(),
        pay_currency: payCurrency.toLowerCase(),
        order_id: order.id,
        order_description: `${orderDescription} — deathbed`,
        ipn_callback_url: `${origin}/api/webhooks/nowpayments`,
      }),
    });

    const np = await npRes.json();
    if (!npRes.ok) {
      console.error("NowPayments payment error:", np);
      return NextResponse.json({ error: np.message || "Failed to create payment" }, { status: 502 });
    }

    await db
      .update(orders)
      .set({
        paymentId: String(np.payment_id),
        payAmount: np.pay_amount != null ? String(np.pay_amount) : null,
      })
      .where(eq(orders.id, order.id));

    return NextResponse.json({
      orderId: order.id,
      payAddress: np.pay_address,
      payAmount: np.pay_amount,
      payCurrency: np.pay_currency,
      paymentId: np.payment_id,
      expiresAt: np.expiration_estimate_date || null,
    });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e.message || "Server error" }, { status: 500 });
  }
}
