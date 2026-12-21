import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPlanById, inferPlanFromOrderAmount } from "@/lib/plans";
import {
  getRazorpayClient,
  verifyRazorpayWebhookSignature,
} from "@/lib/razorpay";

export async function POST(req: Request) {
  try {
    const signature = req.headers.get("x-razorpay-signature");
    if (!signature) {
      return NextResponse.json({ error: "Missing signature" }, { status: 400 });
    }

    const rawBody = await req.text();
    const valid = verifyRazorpayWebhookSignature(rawBody, signature);
    if (!valid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    const paymentEntity = event?.payload?.payment?.entity;

    if (event.event === "payment.captured" && paymentEntity?.order_id) {
      const tx = await prisma.paymentTransaction.findUnique({
        where: { razorpayOrderId: paymentEntity.order_id },
      });

      if (tx && tx.status !== "CAPTURED") {
        let orderNotes: Record<string, string | number | null> = {};
        try {
          const order = await getRazorpayClient().orders.fetch(
            paymentEntity.order_id
          );
          orderNotes =
            (order?.notes as Record<string, string | number | null>) || {};
        } catch {
          orderNotes = {};
        }

        const plan =
          getPlanById(
            typeof orderNotes.planId === "string" ? orderNotes.planId : null
          ) ?? inferPlanFromOrderAmount(tx.amount, tx.quantity);

        const periodEnd = new Date();
        periodEnd.setDate(periodEnd.getDate() + (plan?.durationDays ?? 365));
        const hotelQuota = Math.max(1, tx.quantity);
        const isAddLogins = orderNotes.mode === "add_logins";
        const couponTag =
          typeof orderNotes.couponCode === "string" && orderNotes.couponCode
            ? `:coupon:${orderNotes.couponCode}`
            : "";

        await prisma.$transaction([
          prisma.paymentTransaction.update({
            where: { id: tx.id },
            data: {
              razorpayPaymentId: paymentEntity.id,
              status: "CAPTURED",
            },
          }),
          prisma.organization.update({
            where: { id: tx.organizationId },
            data: {
              planType: plan?.planType ?? "PER_LOGIN",
              razorpaySubscriptionId:
                !isAddLogins && plan
                  ? `plan:${plan.id}${couponTag}`
                  : undefined,
              billingCycle: plan?.billingCycle ?? tx.billingCycle,
              maxLogins: isAddLogins ? { increment: hotelQuota } : hotelQuota,
              maxHotels: isAddLogins ? { increment: hotelQuota } : hotelQuota,
              subscriptionStatus: "ACTIVE",
              currentPeriodEnd: isAddLogins ? undefined : periodEnd,
            },
          }),
        ]);
      }
    }

    if (event.event === "payment.failed" && paymentEntity?.order_id) {
      await prisma.paymentTransaction.updateMany({
        where: {
          razorpayOrderId: paymentEntity.order_id,
          status: "CREATED",
        },
        data: { status: "FAILED" },
      });
    }

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Webhook error" }, { status: 500 });
  }
}
