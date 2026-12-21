import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getPlanCheckoutConfig,
  getRazorpayClient,
} from "@/lib/razorpay";

const createOrderSchema = z.object({
  planId: z.enum(["starter", "growth", "enterprise"]),
  hotelCount: z.coerce.number().int().min(1).max(500).default(1),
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

    const { plan, hotelCount, amountPaise } = getPlanCheckoutConfig(
      parsed.data.planId,
      parsed.data.hotelCount
    );
    const razorpay = getRazorpayClient();

    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `dc_${ctx.organizationId.slice(-8)}_${Date.now()}`,
      notes: {
        organizationId: ctx.organizationId,
        planId: plan.id,
        planName: plan.name,
        hotelCount: String(hotelCount),
        maxLogins: String(hotelCount),
      },
    });

    await prisma.paymentTransaction.create({
      data: {
        organizationId: ctx.organizationId,
        razorpayOrderId: order.id,
        amount: amountPaise,
        currency: "INR",
        planCode: plan.id,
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
      amount: amountPaise,
      currency: "INR",
      planId: plan.id,
      planName: plan.name,
      hotelCount,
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
