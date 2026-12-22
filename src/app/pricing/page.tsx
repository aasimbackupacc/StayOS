import { Suspense } from "react";
import { LandingNavbar } from "@/components/LandingNavbar";
import { PricingCalculator } from "@/components/PricingCalculator";
import { getSessionContext } from "@/lib/auth";
import { validateCouponCode } from "@/lib/coupons";
import {
  BYPASS_RAZORPAY_CHECKOUT,
  getPlanById,
  normalizeHotelCount,
} from "@/lib/plans";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{
    plan?: string;
    hotels?: string;
    coupon?: string;
    checkout?: string;
    payment_required?: string;
  }>;
}) {
  const params = await searchParams;
  const ctx = await getSessionContext();

  const orgRow = ctx
    ? await prisma.organization.findUnique({
        where: { id: ctx.organizationId },
        select: {
          name: true,
          razorpaySubscriptionId: true,
          subscriptionStatus: true,
          maxHotels: true,
          maxLogins: true,
        },
      })
    : null;

  const orgPlan = getPlanById(orgRow?.razorpaySubscriptionId);
  const savedCouponMatch = orgRow?.razorpaySubscriptionId?.match(
    /:coupon:([A-Za-z0-9_-]+)/
  );
  const requestedPlan = getPlanById(params.plan);
  const initialPlanId = requestedPlan?.id ?? orgPlan?.id ?? null;
  const initialCoupon = validateCouponCode(
    params.coupon ?? savedCouponMatch?.[1]
  );

  const currentOrg = orgRow
    ? {
        name: orgRow.name,
        planCode: orgPlan?.id ?? null,
        subscriptionStatus: orgRow.subscriptionStatus,
        maxHotels: orgRow.maxHotels,
        maxLogins: orgRow.maxLogins,
      }
    : null;

  const initialHotelCount = normalizeHotelCount(
    params.hotels ??
      (currentOrg?.maxHotels && currentOrg.maxHotels > 0
        ? currentOrg.maxHotels
        : 1)
  );

  const autoCheckout = !BYPASS_RAZORPAY_CHECKOUT && params.checkout === "1";
  const paymentRequired =
    !BYPASS_RAZORPAY_CHECKOUT &&
    (params.payment_required === "1" ||
      currentOrg?.subscriptionStatus === "PAST_DUE" ||
      currentOrg?.subscriptionStatus === "CANCELLED");

  return (
    <div className="flex min-h-screen flex-col bg-[#fafaf8] text-[#121312]">
      <LandingNavbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex rounded-full border border-[#cde0ad] bg-[#f2f6ea] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#536c2c]">
            1 Login Included Per Hotel
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#121312] sm:text-5xl">
            Choose the right{" "}
            <span className="font-script font-normal tracking-[0.02em] text-[#7c9a4d]">
              plan
            </span>{" "}
            for your hotels
          </h1>
          <p className="mt-4 text-base text-[#5a5f58]">
            {BYPASS_RAZORPAY_CHECKOUT
              ? "Every plan includes 1 login per hotel. Select your plan and hotel count to create your account right away."
              : "Every plan sells strictly 1 login per hotel. Pick your plan tier and select how many hotels you operate to activate instantly via Razorpay Checkout."}
          </p>
        </div>

        <div className="mt-10">
          <Suspense
            fallback={
              <div className="mx-auto max-w-6xl rounded-3xl border border-stone-200 bg-white p-12 text-center text-sm text-[#5a5f58]">
                Loading pricing plans...
              </div>
            }
          >
            <PricingCalculator
              key={`${initialPlanId ?? ""}-${initialHotelCount}-${initialCoupon?.code ?? ""}`}
              initialPlanId={initialPlanId}
              initialHotelCount={initialHotelCount}
              initialCoupon={initialCoupon}
              autoCheckout={autoCheckout}
              paymentRequired={paymentRequired}
              bypassRazorpay={BYPASS_RAZORPAY_CHECKOUT}
              currentOrg={currentOrg}
            />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
