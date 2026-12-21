// Baked fake data for the sandboxed replica gallery. Keyed by SQL table name.
// No real data, no real backend. Everything here is invented.

const now = new Date();
const ago = (h: number) => new Date(now.getTime() - h * 3600_000);

const AFF = "aff-1000-0000-0000-000000000001";

const affiliates = [
  { id: AFF, name: "Kaito Streams", email: null, payoutAddr: "TXn8f3d2mQpLz9kQ2", payoutChain: "usdt-trc20", staffAccountId: "stf-sandbox", commissionPct: "12.00", notes: "YT creator", createdAt: ago(720) },
];

const coupons = [
  { id: "cpn-1", code: "KAITO10", discountType: "percent", discountValue: "10.00", affiliateId: AFF, commissionPctOverride: null, maxRedemptions: null, redeemedCount: 34, minSubtotal: null, active: true, expiresAt: null, notes: null, createdAt: ago(700) },
  { id: "cpn-2", code: "KAITOVIP", discountType: "percent", discountValue: "15.00", affiliateId: AFF, commissionPctOverride: "18.00", maxRedemptions: 100, redeemedCount: 12, minSubtotal: "25.00", active: true, expiresAt: null, notes: "VIP tier", createdAt: ago(300) },
];

const redemption = (id: string, hrsAgo: number, discount: string, commission: string, confirmed: boolean) => ({
  id, couponId: "cpn-1", orderId: "ord-" + id, customerEmail: null, discountApplied: discount,
  affiliateId: AFF, affiliateCommission: commission, confirmed, createdAt: ago(hrsAgo), confirmedAt: confirmed ? ago(hrsAgo) : null,
});

const coupon_redemptions = [
  redemption("r1", 5, "6.48", "5.83", true),
  redemption("r2", 30, "2.50", "3.00", true),
  redemption("r3", 72, "6.48", "5.83", true),
  redemption("r4", 2, "1.08", "1.30", false),
  redemption("r5", 120, "6.48", "5.83", true),
];

const payouts = [
  { id: "pay-1", affiliateId: AFF, staffAccountId: null, chain: "usdt-trc20", asset: "USDT", destinationAddr: "TXn8f3d2mQpLz9kQ2", amountUsd: "11.66", amountNative: "11.66", method: "turnkey", status: "confirmed", turnkeyActivityId: null, txHash: "3aef9c1bd44f7e2a90", failureReason: null, createdAt: ago(200), sentAt: ago(199), confirmedAt: ago(198) },
  { id: "pay-2", affiliateId: AFF, staffAccountId: null, chain: "usdt-trc20", asset: "USDT", destinationAddr: "TXn8f3d2mQpLz9kQ2", amountUsd: "5.83", amountNative: "5.83", method: "turnkey", status: "pending", turnkeyActivityId: null, txHash: null, failureReason: null, createdAt: ago(10), sentAt: null, confirmedAt: null },
];

// payout_lines link paid redemptions to the confirmed payout (r3, r5 already paid).
const payout_lines = [
  { id: "pl-1", payoutId: "pay-1", redemptionId: "r3", amountUsd: "5.83", createdAt: ago(200) },
  { id: "pl-2", payoutId: "pay-1", redemptionId: "r5", amountUsd: "5.83", createdAt: ago(200) },
];

export const MOCK_FIXTURES: Record<string, Record<string, unknown>[]> = {
  affiliates, coupons, coupon_redemptions, payouts, payout_lines,
};
