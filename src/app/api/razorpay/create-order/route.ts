import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateCouponCode } from "@/lib/coupons";
import { applyDiscountPaise } from "@/lib/plans";
import {
  getPlanCheckoutConfig,
  getRazorpayClient,
} from "@/lib/razorpay";

const createOrderSchema = z.object({
  planId: z.enum(["starter", "growth", "enterprise"]),
  hotelCount: z.coerce.number().int().min(1).max(500).default(1),
  couponCode: z.string().trim().optional(),
  mode: z.enum(["replace", "add_logins"]).default("replace"),
});

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please select a valid pricing plan and number of hotels" },
        { status: 400 }
      );
    }

    const rawCoupon = parsed.data.couponCode?.trim();
    const coupon = rawCoupon ? validateCouponCode(rawCoupon) : null;
    if (rawCoupon && !coupon) {
      return NextResponse.json(
        { error: "Invalid coupon code." },
        { status: 400 }
      );
    }

    const { plan, hotelCount, amountPaise: baseAmountPaise } =
      getPlanCheckoutConfig(parsed.data.planId, parsed.data.hotelCount);
    const { finalPaise } = applyDiscountPaise(
      baseAmountPaise,
      coupon?.discountPercent ?? 0
    );

    const isAddLogins = parsed.data.mode === "add_logins";

    // 100% discount coupon (e.g., AASIM100D): Razorpay rejects 0-rupee orders, so activate immediately.
    if (finalPaise <= 0) {
      const periodEnd = new Date();
      periodEnd.setDate(periodEnd.getDate() + plan.durationDays);

      const updatedOrg = await prisma.organization.update({
        where: { id: ctx.organizationId },
        data: {
          planType: plan.planType,
          billingCycle: plan.billingCycle,
          razorpaySubscriptionId: isAddLogins
            ? undefined
            : `plan:${plan.id}${coupon ? `:coupon:${coupon.code}` : ""}`,
          maxHotels: isAddLogins ? { increment: hotelCount } : hotelCount,
          maxLogins: isAddLogins ? { increment: hotelCount } : hotelCount,
          subscriptionStatus: "ACTIVE",
          currentPeriodEnd: isAddLogins ? undefined : periodEnd,
        },
        select: { maxHotels: true, maxLogins: true },
      });

      return NextResponse.json({
        freeActivation: true,
        mode: parsed.data.mode,
        addedLogins: isAddLogins ? hotelCount : undefined,
        planId: plan.id,
        planName: plan.name,
        couponCode: coupon?.code ?? null,
        maxHotels: updatedOrg.maxHotels,
        maxLogins: updatedOrg.maxLogins,
      });
    }

    const razorpay = getRazorpayClient();

    const order = await razorpay.orders.create({
      amount: finalPaise,
      currency: "INR",
      receipt: `dc_${ctx.organizationId.slice(-8)}_${Date.now()}`,
      notes: {
        organizationId: ctx.organizationId,
        mode: parsed.data.mode,
        planId: plan.id,
        planName: plan.name,
        hotelCount: String(hotelCount),
        maxLogins: String(hotelCount),
        couponCode: coupon?.code ?? "",
        discountPercent: String(coupon?.discountPercent ?? 0),
      },
    });

    await prisma.paymentTransaction.create({
      data: {
        organizationId: ctx.organizationId,
        razorpayOrderId: order.id,
        amount: finalPaise,
        currency: "INR",
        quantity: hotelCount,
        billingCycle: plan.billingCycle,
        status: "CREATED",
      },
    });

    const envPublicKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keyId =
      envPublicKey && !envPublicKey.includes("your_key_id")
        ? envPublicKey
        : process.env.RAZORPAY_KEY_ID;

    return NextResponse.json({
      orderId: order.id,
      amount: finalPaise,
      currency: "INR",
      planId: plan.id,
      planName: plan.name,
      hotelCount,
      couponCode: coupon?.code ?? null,
      discountPercent: coupon?.discountPercent ?? 0,
      keyId,
      orgName: ctx.organizationName,
      userEmail: ctx.email,
      userName: ctx.name,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to create Razorpay order"
    );
    return NextResponse.json({ error }, { status });
  }
}
