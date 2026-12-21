import { NextResponse } from "next/server";
import { validateCoupon } from "@/db/coupons";

export const runtime = "nodejs";

// Pure read — the client calls this when the user clicks "Apply" on the
// coupon input so we can preview the discount. The real, authoritative
// validation happens again inside the checkout endpoints, since the client
// can lie about the subtotal here.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { code?: string; subtotal?: number };
    const code = String(body.code ?? "");
    const subtotal = Number(body.subtotal);
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      return NextResponse.json({ valid: false, reason: "Bad subtotal." }, { status: 400 });
    }
    const result = await validateCoupon(code, subtotal);
    if (!result.valid) {
      return NextResponse.json({ valid: false, reason: result.reason });
    }
    return NextResponse.json({
      valid: true,
      code: result.coupon.code,
      discountType: result.coupon.discountType,
      discountValue: Number(result.coupon.discountValue),
      discountAmount: result.discountAmount,
      finalTotal: result.finalTotal,
      hasAffiliate: !!result.affiliate,
    });
  } catch (e: any) {
    console.error("[coupon/validate]", e);
    return NextResponse.json({ valid: false, reason: "Server error." }, { status: 500 });
  }
}
