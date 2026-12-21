"use client";

import { useEffect, useState } from "react";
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
  Sparkles,
  Tag,
  Users,
  X,
} from "lucide-react";
import {
  PRICING_PLANS,
  applyDiscountInr,
  calculatePlanTotalInr,
  getPlanById,
  type HotelQuotaInfo,
} from "@/lib/plans";
import { formatINR } from "@/lib/utils";

declare global {
  interface Window {
    Razorpay: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

type CouponState = {
  code: string;
  discountPercent: number;
} | null;

const QUICK_ADD_AMOUNTS = [1, 2, 5, 10];

export function BuyLoginsModal({
  quota,
  usedHotels,
  bypassRazorpay,
  onClose,
  onSuccess,
}: {
  quota: HotelQuotaInfo;
  usedHotels: number;
  bypassRazorpay: boolean;
  onClose: () => void;
  onSuccess: (result: {
    addedLogins: number;
    maxHotels: number;
    maxLogins: number;
    planName: string;
  }) => void;
}) {
  const [additionalLogins, setAdditionalLogins] = useState(1);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponState>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitting, onClose]);

  const plan = getPlanById(quota.planId) ?? PRICING_PLANS[0];
  const pricing = applyDiscountInr(
    calculatePlanTotalInr(plan, additionalLogins),
    appliedCoupon?.discountPercent ?? 0
  );

  function setQuantity(next: number) {
    if (!Number.isFinite(next)) return;
    setAdditionalLogins(Math.max(1, Math.min(200, Math.floor(next))));
  }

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

  async function handlePurchase() {
    setError(null);
    setSubmitting(true);

    if (bypassRazorpay || pricing.finalInr <= 0) {
      try {
        const res = await fetch("/api/plans/add-logins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            additionalLogins,
            planId: plan.id,
            couponCode: appliedCoupon?.code,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to activate additional logins.");
        }
        onSuccess({
          addedLogins: data.addedLogins ?? additionalLogins,
          maxHotels: data.maxHotels,
          maxLogins: data.maxLogins,
          planName: data.planName || plan.name,
        });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to purchase additional logins."
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      const res = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan.id,
          hotelCount: additionalLogins,
          couponCode: appliedCoupon?.code,
          mode: "add_logins",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to initiate Razorpay checkout.");
      }

      if (data.freeActivation) {
        onSuccess({
          addedLogins: data.addedLogins ?? additionalLogins,
          maxHotels: data.maxHotels,
          maxLogins: data.maxLogins,
          planName: data.planName || plan.name,
        });
        setSubmitting(false);
        return;
      }

      if (typeof window.Razorpay === "undefined") {
        throw new Error("Razorpay checkout is still loading. Please retry.");
      }

      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: "Duocore StayOS",
        description: `+${additionalLogins} Additional Hotel Login${additionalLogins > 1 ? "s" : ""} (${plan.name})`,
        order_id: data.orderId,
        prefill: {
          name: data.userName || "",
          email: data.userEmail || "",
        },
        theme: { color: "#7c9a4d" },
        modal: {
          ondismiss: () => setSubmitting(false),
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          const verifyData = await verifyRes.json();
          setSubmitting(false);
          if (!verifyRes.ok) {
            setError(verifyData.error || "Payment verification failed.");
            return;
          }
          onSuccess({
            addedLogins: verifyData.addedLogins ?? additionalLogins,
            maxHotels:
              verifyData.maxHotels ?? quota.maxHotels + additionalLogins,
            maxLogins:
              verifyData.maxLogins ?? quota.maxLogins + additionalLogins,
            planName: verifyData.planName || plan.name,
          });
        },
      });
      rzp.open();
    } catch (err) {
      setSubmitting(false);
      setError(
        err instanceof Error ? err.message : "Razorpay checkout failed."
      );
    }
  }

  const newTotalHotels = quota.maxHotels + additionalLogins;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      {!bypassRazorpay && (
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="afterInteractive"
        />
      )}

      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-stone-200 bg-[#fafaf8] px-6 py-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cde0ad] bg-[#f2f6ea] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#536c2c]">
              <Sparkles className="h-3 w-3" /> Add Hotel Capacity
            </span>
            <h2 className="mt-2 text-lg font-bold tracking-tight text-[#121312]">
              Buy Additional Hotel Logins
            </h2>
            <p className="mt-0.5 text-xs text-[#5a5f58]">
              Each login unlocks <strong className="text-[#121312]">1 new hotel property</strong> &amp;{" "}
              <strong className="text-[#121312]">1 front-desk login</strong> on your{" "}
              <span className="font-semibold text-[#536c2c]">{plan.name}</span> plan.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-stone-400 transition hover:bg-stone-200/60 hover:text-stone-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Capacity Comparison Strip */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-stone-200 bg-[#fafaf8] p-3.5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5a5f58]">
                Current Capacity
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#121312]">
                <Building2 className="h-4 w-4 text-stone-400" />
                {quota.maxHotels} Hotels
                <span className="text-xs font-normal text-stone-500">
                  ({usedHotels} used)
                </span>
              </div>
            </div>
            <div className="border-l border-stone-200 pl-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#536c2c]">
                After Purchase
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#536c2c]">
                <Users className="h-4 w-4 text-[#648237]" />
                {newTotalHotels} Hotels &amp; Logins
              </div>
            </div>
          </div>

          {/* Quantity Stepper & Quick Presets */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-[#5a5f58]">
                How many extra logins to add?
              </label>
              <span className="font-mono text-xs font-semibold text-[#536c2c]">
                {formatINR(plan.priceInr)} / login / year
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#fafaf8] p-1">
                <button
                  type="button"
                  disabled={submitting || additionalLogins <= 1}
                  onClick={() => setQuantity(additionalLogins - 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#121312] shadow-2xs transition hover:bg-stone-100 disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={additionalLogins}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="h-9 w-16 bg-transparent text-center font-mono text-base font-bold text-[#121312] outline-none"
                />
                <button
                  type="button"
                  disabled={submitting || additionalLogins >= 200}
                  onClick={() => setQuantity(additionalLogins + 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#121312] shadow-2xs transition hover:bg-stone-100 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_ADD_AMOUNTS.map((amt) => {
                  const active = additionalLogins === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      disabled={submitting}
                      onClick={() => setQuantity(amt)}
                      className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                        active
                          ? "border-[#7c9a4d] bg-[#f2f6ea] text-[#536c2c]"
                          : "border-stone-200 bg-white text-[#5a5f58] hover:border-stone-300 hover:text-[#121312]"
                      }`}
                    >
                      +{amt}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Coupon Code */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#5a5f58]">
              <Tag className="h-3.5 w-3.5 text-[#648237]" />
              Coupon Code (Optional)
            </label>
            {appliedCoupon ? (
              <div className="flex items-center justify-between rounded-xl border border-[#cde0ad] bg-[#f2f6ea] px-3.5 py-2.5 text-xs">
                <span className="flex items-center gap-2 font-semibold text-[#536c2c]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="font-mono">{appliedCoupon.code}</span> applied
                  ({appliedCoupon.discountPercent}% off)
                </span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput("");
                    setCouponError(null);
                  }}
                  className="font-semibold text-stone-600 hover:text-[#121312]"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  className="flex-1 rounded-xl border border-stone-200 bg-[#fafaf8] px-3.5 py-2 font-mono text-xs uppercase outline-none focus:border-[#7c9a4d] focus:bg-white"
                />
                <button
                  type="button"
                  disabled={couponBusy || submitting}
                  onClick={handleApplyCoupon}
                  className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-bold text-[#121312] transition hover:bg-stone-50 disabled:opacity-60"
                >
                  {couponBusy ? "Checking..." : "Apply"}
                </button>
              </div>
            )}
            {couponError && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                {couponError}
              </p>
            )}
          </div>

          {/* Price Summary */}
          <div className="space-y-2 rounded-2xl border border-stone-200 bg-[#fafaf8] p-4 text-xs">
            <div className="flex items-center justify-between text-[#5a5f58]">
              <span>
                +{additionalLogins} {plan.name} Login
                {additionalLogins > 1 ? "s" : ""} ({formatINR(plan.priceInr)} ea)
              </span>
              <span className="font-mono font-semibold text-[#121312]">
                {formatINR(pricing.originalInr)}
              </span>
            </div>
            {appliedCoupon && pricing.discountInr > 0 && (
              <div className="flex items-center justify-between text-[#536c2c]">
                <span>
                  Coupon {appliedCoupon.code} ({appliedCoupon.discountPercent}% off)
                </span>
                <span className="font-mono font-semibold">
                  -{formatINR(pricing.discountInr)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-stone-200 pt-2.5 text-sm font-bold text-[#121312]">
              <span>Total Payable</span>
              <span className="font-mono text-base">
                {formatINR(pricing.finalInr)}
              </span>
            </div>
          </div>

          {/* Submit */}
          <button
            type="button"
            disabled={submitting}
            onClick={handlePurchase}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#7c9a4d] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#648237] disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CreditCard className="h-4 w-4" />
            )}
            {bypassRazorpay || pricing.finalInr <= 0 ? (
              <>
                Activate +{additionalLogins} Login
                {additionalLogins > 1 ? "s" : ""} Now
              </>
            ) : (
              <>
                Pay {formatINR(pricing.finalInr)} &amp; Add +{additionalLogins}{" "}
                Login{additionalLogins > 1 ? "s" : ""}
              </>
            )}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>

          {bypassRazorpay && (
            <p className="text-center text-[11px] text-[#5a5f58]">
              Instant activation enabled while Razorpay KYC verification completes.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
