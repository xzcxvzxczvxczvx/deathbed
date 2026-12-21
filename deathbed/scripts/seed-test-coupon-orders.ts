// Seeds 6 paid test orders mirroring seed-test-paid-orders.ts but with the
// TEST10 coupon applied to each, attributed to the Test Affiliate. Tagged
// "test-seed-coupon-order" in notes so re-running wipes the prior batch.
import { config } from "dotenv";
config({ path: ".env.local" });

// Mirror the boost cost helpers from /api/checkout/crypto.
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
  for (let i = fi; i < ti; i++) base += VAL_PRICES[VAL_RANKS[Math.floor(i / 3)]][i % 3];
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
const RIV_ADDONS: Record<string, number> = { live: 0.15, balanced: 0.10, express: 0.25 };
function rivalsIndex(r: string, d: string | undefined): number | null {
  if (r === "Eternity") return RIV_ETERNITY_IDX;
  if (!RIV_RANKS.includes(r as RivRank)) return null;
  const n = Number(d);
  if (!(n >= 1 && n <= 3)) return null;
  return RIV_RANKS.indexOf(r as RivRank) * 3 + (3 - n);
}
function rivalsCost(from: string, to: string, mode = "duo", addons: string[] = []): number | null {
  const fp = from.split(" "); const tp = to.split(" ");
  const fi = rivalsIndex(fp[0], fp[1]); const ti = rivalsIndex(tp[0], tp[1]);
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

(async () => {
  const { db } = await import("../src/db/client");
  const { orders, orderLines, products, categories, coupons, affiliates, couponRedemptions, adminEvents } =
    await import("../src/db/schema");
  const { eq, asc, like, sql } = await import("drizzle-orm");

  // Wipe previous coupon-seed orders so re-running stays idempotent. Also
  // wipe their corresponding admin_events rows.
  const stale = await db
    .select({ id: orders.id })
    .from(orders)
    .where(like(orders.notes, "%test-seed-coupon-order%"));
  if (stale.length > 0) {
    console.log(`Removing ${stale.length} previous coupon-seed orders…`);
    for (const s of stale) {
      await db.delete(adminEvents).where(eq(adminEvents.entityId, s.id));
      await db.delete(orders).where(eq(orders.id, s.id));
    }
  }

  // Fetch the TEST10 coupon and its affiliate. Must already exist.
  const [coupon] = await db.select().from(coupons).where(sql`lower(${coupons.code}) = 'test10'`).limit(1);
  if (!coupon) { console.error("TEST10 coupon not found — run seed-test-coupon.ts first."); process.exit(1); }
  const [aff] = coupon.affiliateId
    ? await db.select().from(affiliates).where(eq(affiliates.id, coupon.affiliateId)).limit(1)
    : [null];

  const cats = await db.select().from(categories).orderBy(asc(categories.sortOrder));
  console.log("Categories:", cats.map((c) => c.id).join(", "));

  const now = new Date();
  const paidAt = new Date(now.getTime() - 5 * 60 * 1000);
  let created = 0;

  for (const cat of cats) {
    const [p] = await db
      .select()
      .from(products)
      .where(eq(products.categoryId, cat.id))
      .limit(1);
    if (!p) { console.log("  skip — no products in", cat.id); continue; }

    let boostFrom: string | null = null;
    let boostTo: string | null = null;
    let boostMode: string | null = null;
    let boostAddons: string[] | null = null;
    let unitPrice = Number(p.price);
    let productNameForOrder = p.name;
    let productNameForLine = p.name;
    const noteParts: string[] = [];

    if (cat.id === "server-boosts") {
      noteParts.push("server-invite: https://discord.gg/test-server-invite");
    } else if (cat.id === "game-boosting") {
      noteParts.push("game-username: TestPlayer#NA1");
      noteParts.push("discord-username: testplayer");
      boostMode = "duo";
      boostAddons = ["live", "express"];
      let computed: number | null;
      if (p.id.includes("rivals")) {
        boostFrom = "Bronze 3"; boostTo = "Diamond 1";
        computed = rivalsCost(boostFrom, boostTo, boostMode, boostAddons);
      } else {
        boostFrom = "Iron 1"; boostTo = "Diamond 2";
        computed = valorantCost(boostFrom, boostTo, boostMode, boostAddons);
      }
      if (computed === null || computed <= 0) { console.log(`  skip ${p.id} — bad cost`); continue; }
      unitPrice = Math.round(computed * 100) / 100;
      const desc = `${boostFrom} → ${boostTo} (${boostMode})`;
      productNameForOrder = `${p.name} ${desc}`;
      productNameForLine = `${p.name} ${desc}`;
    }
    noteParts.push("test-seed-coupon-order");

    const subtotal = unitPrice;
    const discount =
      coupon.discountType === "percent"
        ? Math.round(subtotal * Number(coupon.discountValue)) / 100
        : Number(coupon.discountValue);
    const finalTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
    const commissionPct = aff?.commissionPct != null ? Number(aff.commissionPct) : 0;
    const commission = aff
      ? Math.round((finalTotal * commissionPct) / 100 * 100) / 100
      : null;

    const [order] = await db
      .insert(orders)
      .values({
        customerEmail: "test@deathbed.cc",
        productId: p.id,
        productName: productNameForOrder,
        amount: finalTotal.toFixed(2),
        currency: p.currency,
        status: "paid",
        paymentMethod: "nowpayments",
        paymentId: `test-seed-coupon-${Date.now()}-${cat.id}`,
        payCurrency: "btc",
        payAmount: (finalTotal / 100000).toFixed(8),
        paymentStatus: "confirmed",
        fulfillmentStatus: "processing",
        fulfillmentEvents: [
          { stage: "test:seeded", at: now.toISOString(), by: "seed-script" },
          { stage: "payment:confirmed", at: paidAt.toISOString(), by: "seed-script" },
        ],
        notes: noteParts.join(" | "),
        paidAt,
        couponCode: coupon.code,
        discountApplied: discount.toFixed(2),
        affiliateId: aff?.id ?? null,
      })
      .returning();

    await db.insert(orderLines).values({
      orderId: order.id,
      productId: p.id,
      productName: productNameForLine,
      quantity: 1,
      unitPrice: unitPrice.toFixed(2),
      fulfillmentStatus: "processing",
      boostFrom,
      boostTo,
      boostMode,
      boostAddons,
    });

    await db.insert(couponRedemptions).values({
      couponId: coupon.id,
      orderId: order.id,
      customerEmail: "test@deathbed.cc",
      discountApplied: discount.toFixed(2),
      affiliateId: aff?.id ?? null,
      affiliateCommission: commission != null ? commission.toFixed(2) : null,
      confirmed: true,
      confirmedAt: paidAt,
    });

    await db.update(coupons).set({ redeemedCount: sql`${coupons.redeemedCount} + 1` }).where(eq(coupons.id, coupon.id));

    // Mirror the live applyAndRecord + confirmRedemptionsForOrder log
    // entries so seeded orders appear in the admin activity log too.
    await db.insert(adminEvents).values({
      eventType: "redemption",
      entityType: "redemption",
      entityId: order.id,
      summary: aff
        ? `${coupon.code} used on ${productNameForOrder} — −$${discount.toFixed(2)} (affiliate ${aff.name}${commission != null ? `, owed $${commission.toFixed(2)}` : ""})`
        : `${coupon.code} used on ${productNameForOrder} — −$${discount.toFixed(2)}`,
      meta: {
        orderId: order.id,
        productName: productNameForOrder,
        couponId: coupon.id,
        couponCode: coupon.code,
        discountApplied: discount,
        affiliateId: aff?.id ?? null,
        affiliateName: aff?.name ?? null,
        affiliateCommission: commission,
        customerEmail: "test@deathbed.cc",
      },
    });
    await db.insert(adminEvents).values({
      eventType: "redemption_confirmed",
      entityType: "redemption",
      entityId: order.id,
      summary: `Order ${order.id.slice(0, 8)} paid — redemption confirmed${commission != null ? ` ($${commission.toFixed(2)} commission earned)` : ""}`,
      meta: {
        orderId: order.id,
        productName: productNameForOrder,
        couponId: coupon.id,
        affiliateId: aff?.id ?? null,
        affiliateCommission: commission,
      },
    });

    created++;
    console.log(`  + ${cat.id}: ${p.name} → order ${order.id.slice(0, 8)} ($${finalTotal.toFixed(2)} after −$${discount.toFixed(2)})`);
  }
  console.log(`\nDone — created ${created} paid+couponed test orders for ${coupon.code}.`);
  process.exit(0);
})();
