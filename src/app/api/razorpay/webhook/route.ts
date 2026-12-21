import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPlanById } from "@/lib/plans";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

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
        const plan = getPlanById(tx.planCode);
        const periodEnd = new Date();
        periodEnd.setDate(periodEnd.getDate() + (plan?.durationDays ?? 365));
        const hotelQuota = Math.max(1, tx.quantity);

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
              planCode: plan?.id ?? tx.planCode,
              billingCycle: plan?.billingCycle ?? tx.billingCycle,
              maxLogins: hotelQuota,
              maxHotels: hotelQuota,
              subscriptionStatus: "ACTIVE",
              currentPeriodEnd: periodEnd,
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
