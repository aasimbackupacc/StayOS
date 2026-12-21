import { NextResponse } from "next/server";
import { z } from "zod";
import { validateCouponCode } from "@/lib/coupons";

const validateSchema = z.object({
  code: z.string().trim().min(1, "Enter a coupon code"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = validateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { valid: false, error: parsed.error.issues[0]?.message || "Enter a coupon code" },
        { status: 400 }
      );
    }

    const coupon = validateCouponCode(parsed.data.code);
    if (!coupon) {
      return NextResponse.json(
        { valid: false, error: "Invalid or expired coupon code." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discountPercent: coupon.discountPercent,
    });
  } catch {
    return NextResponse.json(
      { valid: false, error: "Could not validate coupon code." },
      { status: 500 }
    );
  }
}
