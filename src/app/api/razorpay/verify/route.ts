import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlanById } from "@/lib/plans";
import { verifyRazorpayPaymentSignature } from "@/lib/razorpay";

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

    const plan = getPlanById(tx.planCode);

    if (tx.status === "CAPTURED") {
      return NextResponse.json({
        ok: true,
        alreadyProcessed: true,
        planId: plan?.id ?? tx.planCode,
      });
    }

    const periodEnd = new Date();
    periodEnd.setDate(periodEnd.getDate() + (plan?.durationDays ?? 365));

    // Every plan includes strictly 1 login per hotel purchased.
    const hotelQuota = Math.max(1, tx.quantity);

    await prisma.$transaction([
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
          planCode: plan?.id ?? tx.planCode,
          billingCycle: plan?.billingCycle ?? tx.billingCycle,
          maxLogins: hotelQuota,
          maxHotels: hotelQuota,
          subscriptionStatus: "ACTIVE",
          currentPeriodEnd: periodEnd,
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      planId: plan?.id ?? tx.planCode,
      maxLogins: hotelQuota,
      maxHotels: hotelQuota,
      currentPeriodEnd: periodEnd,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Payment verification failed"
    );
    return NextResponse.json({ error }, { status });
  }
}
