import type { BillingCycle, PlanType } from "@prisma/client";

export type PlanId = "starter" | "growth" | "enterprise";

// Temporarily bypass Razorpay payment step while merchant KYC verification completes.
// Flip to `false` once Razorpay API keys are active to enforce Razorpay Checkout.
export const BYPASS_RAZORPAY_CHECKOUT = true;

export interface PricingPlan {
  id: PlanId;
  name: string;
  badge: string;
  priceInr: number;
  amountPaise: number;
  periodLabel: string;
  planType: PlanType;
  billingCycle: BillingCycle;
  durationDays: number;
  tagline: string;
  highlighted?: boolean;
  features: string[];
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "starter",
    name: "Starter",
    badge: "Essential Tier",
    priceInr: 21999,
    amountPaise: 2199900,
    periodLabel: "/ hotel / year",
    planType: "PER_LOGIN",
    billingCycle: "ANNUAL",
    durationDays: 365,
    tagline: "Core front-desk PMS with 1 dedicated login included per hotel.",
    features: [
      "1 isolated login included per hotel",
      "3-step tablet self-check-in + kiosk pin mode",
      "Live Room Board & pending check-in queue",
      "Instant room shift & editable stay charges",
      "CGST + SGST checkout tax invoices",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    badge: "Most Popular",
    priceInr: 29999,
    amountPaise: 2999900,
    periodLabel: "/ hotel / year",
    planType: "PER_LOGIN",
    billingCycle: "ANNUAL",
    durationDays: 365,
    tagline: "Real-time sync and multi-hotel analytics with 1 login per hotel.",
    highlighted: true,
    features: [
      "1 isolated login included per hotel",
      "Everything in Starter",
      "Consolidated Multi-Hotel Admin Command Center",
      "Real-time SSE sync across tablets & front desks",
      "CSV revenue, occupancy & GST report exports",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    badge: "Full Priority",
    priceInr: 39999,
    amountPaise: 3999900,
    periodLabel: "/ hotel / year",
    planType: "ENTERPRISE",
    billingCycle: "ANNUAL",
    durationDays: 365,
    tagline: "Priority hospitality rollout & audit controls with 1 login per hotel.",
    features: [
      "1 isolated login included per hotel",
      "Everything in Growth",
      "Priority onboarding & custom GST setup",
      "Unlimited historical invoices & folio exports",
      "Dedicated multi-property account support",
    ],
  },
];

export const VALID_PLAN_IDS: PlanId[] = ["starter", "growth", "enterprise"];

export function getPlanById(planId?: string | null): PricingPlan | null {
  if (!planId) return null;
  const normalized = planId.replace(/^plan:/, "").split(":")[0];
  return PRICING_PLANS.find((p) => p.id === normalized) ?? null;
}

export function applyDiscountPaise(
  basePaise: number,
  discountPercent: number
): {
  originalPaise: number;
  discountPaise: number;
  finalPaise: number;
} {
  const safeBase = Math.max(0, Math.round(basePaise));
  const safePct = Math.max(0, Math.min(100, Math.floor(discountPercent)));
  const discountPaise = Math.round((safeBase * safePct) / 100);
  const finalPaise = Math.max(0, safeBase - discountPaise);
  return { originalPaise: safeBase, discountPaise, finalPaise };
}

export function applyDiscountInr(
  baseInr: number,
  discountPercent: number
): {
  originalInr: number;
  discountInr: number;
  finalInr: number;
} {
  const { originalPaise, discountPaise, finalPaise } = applyDiscountPaise(
    baseInr * 100,
    discountPercent
  );
  return {
    originalInr: originalPaise / 100,
    discountInr: discountPaise / 100,
    finalInr: finalPaise / 100,
  };
}

export function inferPlanFromOrderAmount(
  amountPaise: number,
  quantity: number
): PricingPlan | null {
  const safeQty = Math.max(1, quantity);
  const perUnit = Math.round(amountPaise / safeQty);
  return PRICING_PLANS.find((p) => p.amountPaise === perUnit) ?? null;
}

export function normalizeHotelCount(count?: number | string | null): number {
  const num = Number(count);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(500, Math.floor(num));
}

export function calculatePlanTotalInr(
  plan: PricingPlan,
  hotelCount: number
): number {
  return plan.priceInr * normalizeHotelCount(hotelCount);
}

export function calculatePlanTotalPaise(
  plan: PricingPlan,
  hotelCount: number
): number {
  return plan.amountPaise * normalizeHotelCount(hotelCount);
}

export type HotelQuotaInfo = {
  maxHotels: number;
  maxLogins: number;
  subscriptionStatus: string;
  planId: PlanId;
  planName: string;
  priceInr: number;
};

export function buildHotelQuotaInfo(org: {
  maxHotels: number;
  maxLogins: number;
  subscriptionStatus: string;
  razorpaySubscriptionId: string | null;
}): HotelQuotaInfo {
  const plan = getPlanById(org.razorpaySubscriptionId) ?? PRICING_PLANS[0];
  return {
    maxHotels: Math.max(1, org.maxHotels),
    maxLogins: Math.max(1, org.maxLogins),
    subscriptionStatus: org.subscriptionStatus,
    planId: plan.id,
    planName: plan.name,
    priceInr: plan.priceInr,
  };
}
