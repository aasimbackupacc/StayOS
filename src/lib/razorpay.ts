import Razorpay from "razorpay";
import crypto from "crypto";
import {
  calculatePlanTotalPaise,
  getPlanById,
  normalizeHotelCount,
  type PlanId,
  type PricingPlan,
} from "@/lib/plans";

export function getRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (
    !keyId ||
    !keySecret ||
    keyId.includes("your_key_id") ||
    keySecret.includes("your_razorpay_key_secret")
  ) {
    throw new Error(
      "Razorpay keys are not configured. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and NEXT_PUBLIC_RAZORPAY_KEY_ID in .env."
    );
  }

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !params.signature) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const signatureBuf = Buffer.from(params.signature, "utf8");
  if (expectedBuf.length !== signatureBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string
): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret || !signature) return false;

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const signatureBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== signatureBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

export function getPlanCheckoutConfig(
  planId: PlanId,
  hotelCount: number
): {
  plan: PricingPlan;
  hotelCount: number;
  amountPaise: number;
} {
  const plan = getPlanById(planId);
  if (!plan) {
    throw new Error("INVALID_PLAN");
  }
  const safeHotels = normalizeHotelCount(hotelCount);
  return {
    plan,
    hotelCount: safeHotels,
    amountPaise: calculatePlanTotalPaise(plan, safeHotels),
  };
}
