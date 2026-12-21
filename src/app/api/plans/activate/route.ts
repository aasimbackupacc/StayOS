import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateCouponCode } from "@/lib/coupons";
import {
  BYPASS_RAZORPAY_CHECKOUT,
  applyDiscountPaise,
  calculatePlanTotalPaise,
  getPlanById,
  normalizeHotelCount,
} from "@/lib/plans";

const activateSchema = z.object({
  planId: z.enum(["starter", "growth", "enterprise"]),
  hotelCount: z.coerce.number().int().min(1).max(500).default(1),
  couponCode: z.string().trim().optional(),
});

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = activateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please select a valid plan and hotel count." },
        { status: 400 }
      );
    }

    const plan = getPlanById(parsed.data.planId);
    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 400 });
    }

    const rawCoupon = parsed.data.couponCode?.trim();
    const coupon = rawCoupon ? validateCouponCode(rawCoupon) : null;
    if (rawCoupon && !coupon) {
      return NextResponse.json(
        { error: "Invalid coupon code." },
        { status: 400 }
      );
    }

    const safeHotels = normalizeHotelCount(parsed.data.hotelCount);
    const { finalPaise } = applyDiscountPaise(
      calculatePlanTotalPaise(plan, safeHotels),
      coupon?.discountPercent ?? 0
    );

    if (!BYPASS_RAZORPAY_CHECKOUT && finalPaise > 0) {
      return NextResponse.json(
        { error: "Direct plan activation requires Razorpay payment." },
        { status: 403 }
      );
    }

    const periodEnd = new Date();
    periodEnd.setDate(periodEnd.getDate() + plan.durationDays);

    await prisma.organization.update({
      where: { id: ctx.organizationId },
      data: {
        planType: plan.planType,
        billingCycle: plan.billingCycle,
        razorpaySubscriptionId: `plan:${plan.id}${coupon ? `:coupon:${coupon.code}` : ""}`,
        maxHotels: safeHotels,
        maxLogins: safeHotels,
        subscriptionStatus: "ACTIVE",
        currentPeriodEnd: periodEnd,
      },
    });

    return NextResponse.json({
      ok: true,
      planId: plan.id,
      couponCode: coupon?.code ?? null,
      discountPercent: coupon?.discountPercent ?? 0,
      maxHotels: safeHotels,
      maxLogins: safeHotels,
      currentPeriodEnd: periodEnd,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to activate plan"
    );
    return NextResponse.json({ error }, { status });
  }
}
