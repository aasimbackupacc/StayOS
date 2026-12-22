"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Script from "next/script";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  X,
} from "lucide-react";
import { validateCouponCode } from "@/lib/coupons";
import {
  PRICING_PLANS,
  applyDiscountInr,
  calculatePlanTotalInr,
  getPlanById,
  normalizeHotelCount,
  type PlanId,
} from "@/lib/plans";
import {
  RAZORPAY_CHECKOUT_SCRIPT_URL,
  startRazorpayOrderCheckout,
} from "@/lib/razorpay-client";
import { formatINR } from "@/lib/utils";

type CurrentOrgSummary = {
  name: string;
  planCode: string | null;
  subscriptionStatus: string;
  maxHotels: number;
  maxLogins: number;
} | null;

type CouponState = {
  code: string;
  discountPercent: number;
} | null;

export function PricingCalculator({
  initialPlanId = null,
  initialHotelCount = 1,
  initialCoupon = null,
  autoCheckout = false,
  paymentRequired = false,
  bypassRazorpay = false,
  currentOrg = null,
}: {
  initialPlanId?: PlanId | null;
  initialHotelCount?: number;
  initialCoupon?: CouponState;
  autoCheckout?: boolean;
  paymentRequired?: boolean;
  bypassRazorpay?: boolean;
  currentOrg?: CurrentOrgSummary;
}) {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const didAutoLaunch = useRef(false);

  const urlPlanId = getPlanById(searchParams.get("plan"))?.id ?? null;
  const urlHotelsRaw = searchParams.get("hotels");
  const urlCoupon = validateCouponCode(searchParams.get("coupon"));
  const urlCheckout = searchParams.get("checkout") === "1";

  const resolvedInitialPlanId = urlPlanId ?? initialPlanId;
  const resolvedInitialHotelCount = normalizeHotelCount(
    urlHotelsRaw ?? initialHotelCount
  );
  const resolvedInitialCoupon = urlCoupon ?? initialCoupon;
  const resolvedAutoCheckout =
    !bypassRazorpay && (autoCheckout || urlCheckout);

  const [hotelCount, setHotelCount] = useState(() => resolvedInitialHotelCount);
  const [couponInput, setCouponInput] = useState(
    resolvedInitialCoupon?.code ?? ""
  );
  const [appliedCoupon, setAppliedCoupon] = useState<CouponState>(
    resolvedInitialCoupon
  );
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [loadingPlanId, setLoadingPlanId] = useState<PlanId | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isNonAdminUser = Boolean(
    session?.user && session.user.role !== "ORG_ADMIN"
  );
  const activePaidPlanId =
    currentOrg?.subscriptionStatus === "ACTIVE" ? currentOrg.planCode : null;
  const pendingPlan =
    getPlanById(resolvedInitialPlanId) ??
    getPlanById(currentOrg?.planCode) ??
    PRICING_PLANS[1];
  const pendingPricing = applyDiscountInr(
    calculatePlanTotalInr(pendingPlan, hotelCount),
    appliedCoupon?.discountPercent ?? 0
  );

  async function handleApplyCoupon() {
    setCouponError(null);
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setCouponError("Enter a coupon code.");
      return;
    }

    setCouponBusy(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setAppliedCoupon(null);
        setCouponError(data.error || "Invalid coupon code.");
        return;
      }
      setAppliedCoupon({
        code: data.code,
        discountPercent: data.discountPercent,
      });
      setCouponInput(data.code);
    } catch {
      setCouponError("Could not validate coupon code.");
    } finally {
      setCouponBusy(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  }

  const handleSelectPlan = useCallback(
    async (
      planId: PlanId,
      targetHotels = hotelCount,
      targetCoupon = appliedCoupon
    ) => {
      setMessage(null);
      const plan = getPlanById(planId);
      if (!plan) return;
      const safeHotels = normalizeHotelCount(targetHotels);

      // Account creation requires choosing a plan first.
      if (!session?.user) {
        const qs = new URLSearchParams({
          plan: plan.id,
          hotels: String(safeHotels),
        });
        if (targetCoupon?.code) {
          qs.set("coupon", targetCoupon.code);
        }
        router.push(`/signup?${qs.toString()}`);
        return;
      }

      if (isNonAdminUser) {
        setMessage({
          type: "error",
          text: "Only Organization Admins can subscribe or upgrade plans.",
        });
        return;
      }

      setLoadingPlanId(plan.id);

      const { finalInr } = applyDiscountInr(
        calculatePlanTotalInr(plan, safeHotels),
        targetCoupon?.discountPercent ?? 0
      );

      // Bypass Razorpay when under verification or when a 100% coupon reduces total to ₹0.
      if (bypassRazorpay || finalInr <= 0) {
        try {
          const res = await fetch("/api/plans/activate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              planId: plan.id,
              hotelCount: safeHotels,
              couponCode: targetCoupon?.code,
            }),
          });
          const data = await res.json();
          setLoadingPlanId(null);
          if (!res.ok) {
            throw new Error(data.error || "Unable to activate plan");
          }
          setMessage({
            type: "success",
            text: `${plan.name} Plan activated for ${safeHotels} hotel${safeHotels > 1 ? "s" : ""}! Redirecting to your workspace...`,
          });
          router.push("/dashboard/hotels");
          router.refresh();
        } catch (err) {
          setLoadingPlanId(null);
          setMessage({
            type: "error",
            text: err instanceof Error ? err.message : "Plan activation failed",
          });
        }
        return;
      }

      try {
        await startRazorpayOrderCheckout({
          planId: plan.id,
          hotelCount: safeHotels,
          couponCode: targetCoupon?.code,
          mode: "replace",
          description: `${plan.name} Plan (${safeHotels} Hotel${safeHotels > 1 ? "s" : ""} • 1 Login / hotel)`,
          themeColor: "#7c9a4d",
          onFreeActivation: () => {
            setLoadingPlanId(null);
            setMessage({
              type: "success",
              text: `${plan.name} Plan activated! Redirecting to your workspace...`,
            });
            router.push("/dashboard/hotels");
            router.refresh();
          },
          onPaymentSuccess: () => {
            setLoadingPlanId(null);
            setMessage({
              type: "success",
              text: `${plan.name} Plan activated for ${safeHotels} hotel${safeHotels > 1 ? "s" : ""}! Redirecting to your workspace...`,
            });
            router.push("/dashboard/hotels");
            router.refresh();
          },
          onDismiss: () => {
            setLoadingPlanId(null);
          },
          onError: (msg) => {
            setLoadingPlanId(null);
            setMessage({
              type: "error",
              text: msg,
            });
          },
        });
      } catch (err) {
        setLoadingPlanId(null);
        setMessage({
          type: "error",
          text: err instanceof Error ? err.message : "Razorpay checkout failed",
        });
      }
    },
    [
      appliedCoupon,
      bypassRazorpay,
      hotelCount,
      isNonAdminUser,
      router,
      session?.user,
    ]
  );

  useEffect(() => {
    if (
      resolvedAutoCheckout &&
      !didAutoLaunch.current &&
      session?.user &&
      !isNonAdminUser &&
      resolvedInitialPlanId
    ) {
      didAutoLaunch.current = true;
      void handleSelectPlan(
        resolvedInitialPlanId,
        resolvedInitialHotelCount,
        resolvedInitialCoupon
      );
    }
  }, [
    handleSelectPlan,
    isNonAdminUser,
    resolvedAutoCheckout,
    resolvedInitialCoupon,
    resolvedInitialHotelCount,
    resolvedInitialPlanId,
    session?.user,
  ]);

  return (
    <>
      {!bypassRazorpay && (
        <Script
          src={RAZORPAY_CHECKOUT_SCRIPT_URL}
          strategy="afterInteractive"
        />
      )}

      <div className="mx-auto max-w-6xl space-y-6">
        {session?.user && paymentRequired && currentOrg && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#7c9a4d]/40 bg-[#f2f6ea] px-6 py-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#536c2c]" />
              <div>
                <p className="text-sm font-bold text-[#121312]">
                  Activate {currentOrg.name} to access your dashboard
                </p>
                <p className="mt-0.5 text-xs text-stone-700">
                  Complete Razorpay checkout for{" "}
                  <span className="font-semibold">
                    {pendingPlan.name} ({hotelCount} Hotel
                    {hotelCount > 1 ? "s" : ""})
                  </span>{" "}
                  — {formatINR(pendingPricing.finalInr)}, or adjust hotels/plan
                  below.
                </p>
              </div>
            </div>
            {!isNonAdminUser && (
              <button
                type="button"
                disabled={loadingPlanId !== null}
                onClick={() => handleSelectPlan(pendingPlan.id)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#121312] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-60"
              >
                {loadingPlanId === pendingPlan.id ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Opening Razorpay...
                  </>
                ) : (
                  <>
                    <CreditCard className="h-3.5 w-3.5 text-[#a8c673]" />
                    Pay {formatINR(pendingPricing.finalInr)} Now
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* Hotel Count & Coupon Controls */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white px-6 py-4 shadow-2xs lg:col-span-7">
            <div>
              <p className="text-sm font-bold text-[#121312]">
                How many hotels do you manage?
              </p>
              <p className="text-xs text-[#5a5f58]">
                Every plan includes 1 hotel + 1 dedicated login per property.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setHotelCount((n) => Math.max(1, n - 1))}
                aria-label="Decrease hotels"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-300 bg-[#fafaf8] text-stone-700 transition hover:bg-stone-100"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                type="number"
                min={1}
                max={500}
                aria-label="Number of hotels"
                value={hotelCount}
                onChange={(e) =>
                  setHotelCount(normalizeHotelCount(e.target.value))
                }
                className="h-9 w-16 rounded-xl border border-stone-300 bg-white text-center font-mono text-sm font-bold text-[#121312] outline-none focus:border-[#7c9a4d]"
              />
              <button
                type="button"
                onClick={() => setHotelCount((n) => Math.min(500, n + 1))}
                aria-label="Increase hotels"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-300 bg-[#fafaf8] text-stone-700 transition hover:bg-stone-100"
              >
                <Plus className="h-4 w-4" />
              </button>
              <span className="ml-1 text-xs font-semibold text-stone-600">
                Hotel{hotelCount > 1 ? "s" : ""}
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-center rounded-2xl border border-stone-200 bg-white px-5 py-4 shadow-2xs lg:col-span-5">
            {appliedCoupon ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f2f6ea] text-[#536c2c]">
                    <Tag className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-mono text-xs font-bold text-[#121312]">
                      {appliedCoupon.code} Applied
                    </p>
                    <p className="text-[11px] font-semibold text-[#648237]">
                      {appliedCoupon.discountPercent}% discount active
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100"
                >
                  <X className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            ) : (
              <div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        if (couponError) setCouponError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleApplyCoupon();
                        }
                      }}
                      placeholder="Have a coupon code?"
                      className="w-full rounded-xl border border-stone-300 bg-white py-2 pr-3 pl-9 font-mono text-xs uppercase outline-none focus:border-[#7c9a4d]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={couponBusy}
                    onClick={handleApplyCoupon}
                    className="rounded-xl bg-[#121312] px-4 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:opacity-60"
                  >
                    {couponBusy ? "..." : "Apply"}
                  </button>
                </div>
                {couponError && (
                  <p className="mt-1.5 text-[11px] font-medium text-rose-600">
                    {couponError}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {isNonAdminUser && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
            Signed in as a property staff account. Only your Organization Admin
            can subscribe or upgrade a plan.
          </div>
        )}

        {message && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium ${
              message.type === "success"
                ? "border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c]"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* 3 Fixed Plans */}
        <div className="grid gap-6 lg:grid-cols-3">
          {PRICING_PLANS.map((plan) => {
            const isHighlighted = Boolean(plan.highlighted);
            const isSelected = initialPlanId === plan.id;
            const isCurrentActive = activePaidPlanId === plan.id;
            const isBusy = loadingPlanId === plan.id;
            const baseTotalInr = calculatePlanTotalInr(plan, hotelCount);
            const { originalInr, finalInr } = applyDiscountInr(
              baseTotalInr,
              appliedCoupon?.discountPercent ?? 0
            );

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-3xl border p-7 transition sm:p-8 ${
                  isHighlighted
                    ? "border-[#121312] bg-[#121312] text-white shadow-xl shadow-black/15"
                    : "border-stone-200 bg-white text-[#121312] shadow-xs hover:border-[#7c9a4d]/60"
                } ${isSelected ? "ring-2 ring-[#7c9a4d]" : ""}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-bold">{plan.name}</h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                        isCurrentActive
                          ? "bg-[#7c9a4d] text-white"
                          : appliedCoupon
                            ? "bg-[#7c9a4d] text-white"
                            : isHighlighted
                              ? "border border-[#7c9a4d]/40 bg-[#7c9a4d]/20 text-[#a8c673]"
                              : "border border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c]"
                      }`}
                    >
                      {isHighlighted && !isCurrentActive && !appliedCoupon && (
                        <Sparkles className="h-3 w-3" />
                      )}
                      {isCurrentActive
                        ? "Active Plan"
                        : appliedCoupon
                          ? `${appliedCoupon.discountPercent}% OFF`
                          : plan.badge}
                    </span>
                  </div>

                  <p
                    className={`mt-3 text-sm leading-relaxed ${
                      isHighlighted ? "text-stone-300" : "text-[#5a5f58]"
                    }`}
                  >
                    {plan.tagline}
                  </p>

                  <div className="mt-6 border-b border-current/10 pb-5">
                    {appliedCoupon && (
                      <div className="mb-1 flex items-center gap-2 text-xs">
                        <span
                          className={`font-mono line-through ${
                            isHighlighted ? "text-stone-500" : "text-stone-400"
                          }`}
                        >
                          {formatINR(originalInr)}
                        </span>
                        <span className="font-semibold text-[#7c9a4d]">
                          Save {formatINR(originalInr - finalInr)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-4xl font-extrabold tracking-tight">
                        {formatINR(finalInr)}
                      </span>
                      <span
                        className={`text-sm font-medium ${
                          isHighlighted ? "text-stone-400" : "text-stone-500"
                        }`}
                      >
                        / year
                      </span>
                    </div>
                    <p
                      className={`mt-1 text-xs ${
                        isHighlighted ? "text-stone-400" : "text-stone-500"
                      }`}
                    >
                      {formatINR(plan.priceInr)} per hotel &times; {hotelCount}{" "}
                      hotel{hotelCount > 1 ? "s" : ""}
                    </p>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <div
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        isHighlighted
                          ? "border-white/10 bg-white/[0.04] text-stone-200"
                          : "border-stone-200 bg-[#fafaf8] text-stone-700"
                      }`}
                    >
                      <Building2 className="h-3.5 w-3.5 text-[#7c9a4d]" />
                      <span>
                        {hotelCount} Hotel{hotelCount > 1 ? "s" : ""}
                      </span>
                    </div>
                    <div
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        isHighlighted
                          ? "border-white/10 bg-white/[0.04] text-stone-200"
                          : "border-stone-200 bg-[#fafaf8] text-stone-700"
                      }`}
                    >
                      <Users className="h-3.5 w-3.5 text-[#7c9a4d]" />
                      <span>
                        {hotelCount} Login{hotelCount > 1 ? "s" : ""} (1/hotel)
                      </span>
                    </div>
                  </div>

                  <ul className="mt-6 space-y-3 text-sm">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className={`flex items-start gap-2.5 ${
                          isHighlighted ? "text-stone-200" : "text-stone-700"
                        }`}
                      >
                        <CheckCircle2
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isHighlighted ? "text-[#a8c673]" : "text-[#7c9a4d]"
                          }`}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <button
                    type="button"
                    disabled={loadingPlanId !== null || isNonAdminUser}
                    onClick={() => handleSelectPlan(plan.id)}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold transition disabled:opacity-60 ${
                      isHighlighted
                        ? "bg-[#7c9a4d] text-white shadow-lg shadow-[#7c9a4d]/20 hover:bg-[#648237]"
                        : "bg-[#121312] text-white hover:bg-stone-800"
                    }`}
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {bypassRazorpay || finalInr <= 0
                          ? "Activating..."
                          : "Opening Razorpay..."}
                      </>
                    ) : session?.user ? (
                      bypassRazorpay || finalInr <= 0 ? (
                        <>
                          <span>
                            {isCurrentActive
                              ? `Update ${plan.name} (${hotelCount} Hotel${hotelCount > 1 ? "s" : ""})`
                              : `Activate ${plan.name} (${formatINR(finalInr)})`}
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      ) : (
                        <>
                          <CreditCard className="h-4 w-4" />
                          {isCurrentActive
                            ? `Renew ${plan.name} (${formatINR(finalInr)})`
                            : `Pay ${formatINR(finalInr)} with Razorpay`}
                        </>
                      )
                    ) : (
                      <>
                        <span>
                          Select {plan.name} ({formatINR(finalInr)})
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="flex items-center justify-center gap-2 pt-2 text-xs text-stone-500">
          <ShieldCheck className="h-4 w-4 text-[#648237]" />
          {bypassRazorpay
            ? "Instant plan activation enabled while Razorpay merchant KYC verification is in progress."
            : "Secured by Razorpay Checkout • Supports UPI, Credit/Debit Cards & NetBanking"}
        </p>
      </div>
    </>
  );
}
