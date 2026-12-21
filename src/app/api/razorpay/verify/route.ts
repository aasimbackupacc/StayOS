import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlanById, inferPlanFromOrderAmount } from "@/lib/plans";
import {
  getRazorpayClient,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay";
import { publishOrgEvent } from "@/lib/realtime";

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Missing payment verification fields" },
        { status: 400 }
      );
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      parsed.data;

    const isValid = verifyRazorpayPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid payment signature" },
        { status: 400 }
      );
    }

    const tx = await prisma.paymentTransaction.findUnique({
      where: { razorpayOrderId: razorpay_order_id },
    });

    if (!tx || tx.organizationId !== ctx.organizationId) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    let orderNotes: Record<string, string | number | null> = {};
    try {
      const order = await getRazorpayClient().orders.fetch(razorpay_order_id);
      orderNotes = (order?.notes as Record<string, string | number | null>) || {};
    } catch {
      orderNotes = {};
    }

    const plan =
      getPlanById(
        typeof orderNotes.planId === "string" ? orderNotes.planId : null
      ) ?? inferPlanFromOrderAmount(tx.amount, tx.quantity);

    if (tx.status === "CAPTURED") {
      const org = await prisma.organization.findUnique({
        where: { id: ctx.organizationId },
        select: { maxHotels: true, maxLogins: true },
      });
      const isAddLogins = orderNotes.mode === "add_logins";
      return NextResponse.json({
        ok: true,
        alreadyProcessed: true,
        mode: isAddLogins ? "add_logins" : "replace",
        addedLogins: isAddLogins ? Math.max(1, tx.quantity) : undefined,
        planId: plan?.id ?? null,
        planName: plan?.name ?? null,
        maxHotels: org?.maxHotels,
        maxLogins: org?.maxLogins,
      });
    }

    const periodEnd = new Date();
    periodEnd.setDate(periodEnd.getDate() + (plan?.durationDays ?? 365));

    // Every plan includes strictly 1 login per hotel purchased.
    const hotelQuota = Math.max(1, tx.quantity);
    const isAddLogins = orderNotes.mode === "add_logins";
    const couponTag =
      typeof orderNotes.couponCode === "string" && orderNotes.couponCode
        ? `:coupon:${orderNotes.couponCode}`
        : "";

    const [, updatedOrg] = await prisma.$transaction([
      prisma.paymentTransaction.update({
        where: { id: tx.id },
        data: {
          razorpayPaymentId: razorpay_payment_id,
          razorpaySignature: razorpay_signature,
          status: "CAPTURED",
        },
      }),
      prisma.organization.update({
        where: { id: ctx.organizationId },
        data: {
          planType: plan?.planType ?? "PER_LOGIN",
          razorpaySubscriptionId:
            !isAddLogins && plan ? `plan:${plan.id}${couponTag}` : undefined,
          billingCycle: plan?.billingCycle ?? tx.billingCycle,
          maxLogins: isAddLogins ? { increment: hotelQuota } : hotelQuota,
          maxHotels: isAddLogins ? { increment: hotelQuota } : hotelQuota,
          subscriptionStatus: "ACTIVE",
          currentPeriodEnd: isAddLogins ? undefined : periodEnd,
        },
        select: { maxHotels: true, maxLogins: true, currentPeriodEnd: true },
      }),
    ]);

    publishOrgEvent(ctx.organizationId, null, "team:updated");

    return NextResponse.json({
      ok: true,
      mode: isAddLogins ? "add_logins" : "replace",
      addedLogins: isAddLogins ? hotelQuota : undefined,
      planId: plan?.id ?? null,
      planName: plan?.name ?? null,
      maxLogins: updatedOrg.maxLogins,
      maxHotels: updatedOrg.maxHotels,
      currentPeriodEnd: updatedOrg.currentPeriodEnd ?? periodEnd,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Payment verification failed"
    );
    return NextResponse.json({ error }, { status });
  }
}
