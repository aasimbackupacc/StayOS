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
  PRICING_PLANS,
  applyDiscountPaise,
  calculatePlanTotalPaise,
  getPlanById,
} from "@/lib/plans";
import { publishOrgEvent } from "@/lib/realtime";

const addLoginsSchema = z.object({
  additionalLogins: z.coerce.number().int().min(1).max(200),
  planId: z.enum(["starter", "growth", "enterprise"]).optional(),
  couponCode: z.string().trim().optional(),
});

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = addLoginsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter at least 1 additional hotel login (max 200)." },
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

    const org = await prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      select: {
        maxHotels: true,
        maxLogins: true,
        razorpaySubscriptionId: true,
        subscriptionStatus: true,
        currentPeriodEnd: true,
      },
    });

    if (!org) {
      return NextResponse.json(
        { error: "Organization not found." },
        { status: 404 }
      );
    }

    const plan =
      getPlanById(parsed.data.planId) ??
      getPlanById(org.razorpaySubscriptionId) ??
      PRICING_PLANS[0];

    const additionalLogins = parsed.data.additionalLogins;
    const { finalPaise } = applyDiscountPaise(
      calculatePlanTotalPaise(plan, additionalLogins),
      coupon?.discountPercent ?? 0
    );

    if (!BYPASS_RAZORPAY_CHECKOUT && finalPaise > 0) {
      return NextResponse.json(
        { error: "Additional logins require Razorpay payment." },
        { status: 403 }
      );
    }

    const now = new Date();
    const periodEnd =
      org.currentPeriodEnd && org.currentPeriodEnd > now
        ? org.currentPeriodEnd
        : (() => {
            const d = new Date();
            d.setDate(d.getDate() + plan.durationDays);
            return d;
          })();

    const updated = await prisma.organization.update({
      where: { id: ctx.organizationId },
      data: {
        planType: plan.planType,
        billingCycle: plan.billingCycle,
        razorpaySubscriptionId:
          org.razorpaySubscriptionId ||
          `plan:${plan.id}${coupon ? `:coupon:${coupon.code}` : ""}`,
        maxHotels: { increment: additionalLogins },
        maxLogins: { increment: additionalLogins },
        subscriptionStatus: "ACTIVE",
        currentPeriodEnd: periodEnd,
      },
      select: {
        maxHotels: true,
        maxLogins: true,
        subscriptionStatus: true,
      },
    });

    publishOrgEvent(ctx.organizationId, null, "team:updated");

    return NextResponse.json({
      ok: true,
      addedLogins: additionalLogins,
      planId: plan.id,
      planName: plan.name,
      priceInr: plan.priceInr,
      couponCode: coupon?.code ?? null,
      discountPercent: coupon?.discountPercent ?? 0,
      maxHotels: updated.maxHotels,
      maxLogins: updated.maxLogins,
      subscriptionStatus: updated.subscriptionStatus,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to purchase additional logins"
    );
    return NextResponse.json({ error }, { status });
  }
}
