"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Script from "next/script";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Mail,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  User,
  X,
} from "lucide-react";
import {
  BYPASS_RAZORPAY_CHECKOUT,
  PRICING_PLANS,
  applyDiscountInr,
  calculatePlanTotalInr,
  getPlanById,
  normalizeHotelCount,
  type PlanId,
} from "@/lib/plans";
import { COUNTRY_CODES, formatPhoneWithCode } from "@/lib/country-codes";
import { CustomSelect } from "@/components/CustomSelect";
import { PhonePePinField, PhonePePinPad } from "@/components/PhonePePinInput";
import {
  RAZORPAY_CHECKOUT_SCRIPT_URL,
  startRazorpayOrderCheckout,
} from "@/lib/razorpay-client";
import { formatINR } from "@/lib/utils";

type CouponState = {
  code: string;
  discountPercent: number;
} | null;

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedPlan = getPlanById(searchParams.get("plan"));
  const initialHotels = normalizeHotelCount(searchParams.get("hotels"));
  const urlCoupon = searchParams.get("coupon");

  const [form, setForm] = useState({
    organizationName: "",
    hotelCount: initialHotels,
    name: "",
    countryCode: "+91",
    phone: "",
    email: "",
    password: "",
  });
  const [couponInput, setCouponInput] = useState(
    urlCoupon ? urlCoupon.toUpperCase() : ""
  );
  const [appliedCoupon, setAppliedCoupon] = useState<CouponState>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [emailUnlocked, setEmailUnlocked] = useState(false);
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifiedEmailState, setVerifiedEmailState] = useState<{
    email: string;
    token: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = urlCoupon?.trim().toUpperCase();
    if (!code) return;
    let cancelled = false;
    fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    })
      .then((res) => res.json().then((d) => ({ ok: res.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (ok && d.valid) {
          setAppliedCoupon({
            code: d.code,
            discountPercent: d.discountPercent,
          });
          setCouponInput(d.code);
        }
      })
      .catch(() => {
        // Ignore URL pre-check errors
      });
    return () => {
      cancelled = true;
    };
  }, [urlCoupon]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Hard UI guard: nobody can create an account without choosing one of the 3 plans first.
  if (!selectedPlan) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#fafaf8] px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-4xl rounded-3xl border border-stone-200 bg-white p-8 shadow-sm sm:p-10">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cde0ad] bg-[#f2f6ea] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#536c2c]">
              <Lock className="h-3.5 w-3.5" />
              Plan Selection Required
            </span>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#121312] sm:text-3xl">
              Select a Plan Before Creating Your Account
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[#5a5f58]">
              An active plan is required to provision your hotel workspace.
              Every plan includes 1 login per hotel—pick your plan below.
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {PRICING_PLANS.map((plan) => (
              <Link
                key={plan.id}
                href={`/signup?plan=${plan.id}`}
                className={`group flex flex-col justify-between rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:shadow-md ${
                  plan.highlighted
                    ? "border-[#121312] bg-[#121312] text-white"
                    : "border-stone-200 bg-[#fafaf8] text-[#121312] hover:border-[#7c9a4d]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">{plan.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        plan.highlighted
                          ? "bg-[#7c9a4d] text-white"
                          : "bg-[#f2f6ea] text-[#536c2c]"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="font-mono text-2xl font-extrabold">
                      {formatINR(plan.priceInr)}
                    </span>
                    <span
                      className={`text-xs ${
                        plan.highlighted ? "text-stone-400" : "text-stone-500"
                      }`}
                    >
                      {plan.periodLabel}
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-xs ${
                      plan.highlighted ? "text-stone-300" : "text-[#5a5f58]"
                    }`}
                  >
                    1 Hotel &bull; 1 Login included per hotel
                  </p>
                </div>

                <span
                  className={`mt-5 inline-flex items-center gap-1.5 text-xs font-bold ${
                    plan.highlighted
                      ? "text-[#a8c673]"
                      : "text-[#648237] group-hover:underline"
                  }`}
                >
                  Select {plan.name}
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5 text-xs text-stone-500">
            <Link
              href="/pricing"
              className="font-semibold text-[#648237] hover:underline"
            >
              View full plan comparison &rarr;
            </Link>
            <span>
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-[#121312] hover:underline"
              >
                Log in
              </Link>
            </span>
          </div>
        </div>
      </div>
    );
  }

  const safeHotels = normalizeHotelCount(form.hotelCount);
  const baseTotalInr = calculatePlanTotalInr(selectedPlan, safeHotels);
  const { originalInr, discountInr, finalInr } = applyDiscountInr(
    baseTotalInr,
    appliedCoupon?.discountPercent ?? 0
  );

  function switchPlanInUrl(planId: PlanId) {
    const qs = new URLSearchParams({
      plan: planId,
      hotels: String(safeHotels),
    });
    if (appliedCoupon?.code) {
      qs.set("coupon", appliedCoupon.code);
    }
    router.replace(`/signup?${qs.toString()}`);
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

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  }

  async function completeSignup(verificationToken: string) {
    if (!selectedPlan) return;
    setError(null);
    setLoading(true);

    try {
      const formattedPhone =
        formatPhoneWithCode(form.countryCode, form.phone) || undefined;

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlan.id,
          hotelCount: safeHotels,
          couponCode: appliedCoupon?.code,
          organizationName: form.organizationName,
          name: form.name,
          phone: formattedPhone,
          email: form.email,
          password: form.password,
          verificationToken,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setVerifiedEmailState(null);
        }
        throw new Error(data.error || "Could not create account");
      }

      const signInRes = await signIn("credentials", {
        email: form.email,
        password: form.password,
        redirect: false,
      });

      if (signInRes?.error) {
        throw new Error(
          signInRes.error === "CredentialsSignin"
            ? "Account saved, but automatic sign-in failed. Please sign in to complete payment."
            : signInRes.error
        );
      }

      if (BYPASS_RAZORPAY_CHECKOUT || finalInr <= 0) {
        router.push("/dashboard/hotels");
        router.refresh();
        return;
      }

      await startRazorpayOrderCheckout({
        planId: selectedPlan.id,
        hotelCount: safeHotels,
        couponCode: appliedCoupon?.code,
        mode: "replace",
        description: `${selectedPlan.name} Plan (${safeHotels} ${
          safeHotels === 1 ? "hotel" : "hotels"
        }) - 365-day license${
          appliedCoupon ? ` [${appliedCoupon.code}]` : ""
        }`,
        prefill: {
          name: form.name.trim(),
          email: form.email.trim(),
          contact: formattedPhone,
        },
        onFreeActivation: () => {
          router.push("/dashboard/hotels");
          router.refresh();
        },
        onPaymentSuccess: () => {
          router.push("/dashboard/hotels");
          router.refresh();
        },
        onDismiss: () => {
          setLoading(false);
          setError(
            "Razorpay checkout was closed before payment completed. Click Create Account & Pay below to reopen it."
          );
        },
        onError: (msg) => {
          setLoading(false);
          setError(msg);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
      setLoading(false);
    }
  }

  async function sendSignupOtp() {
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email.trim(),
          purpose: "SIGNUP",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (typeof data.retryAfterSec === "number") {
          setResendCooldown(data.retryAfterSec);
        }
        throw new Error(data.error || "Could not send verification OTP.");
      }
      setResendCooldown(Number(data.resendCooldownSec ?? 30));
      setOtpCode("");
      setOtpModalOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send OTP.";
      if (otpModalOpen) {
        setOtpError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setOtpBusy(false);
      setLoading(false);
    }
  }

  async function handleVerifySignupOtp() {
    if (!/^\d{4}$/.test(otpCode)) return;
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email.trim(),
          purpose: "SIGNUP",
          otp: otpCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid OTP code.");
      }
      const normalizedEmail = form.email.trim().toLowerCase();
      setVerifiedEmailState({
        email: normalizedEmail,
        token: data.verificationToken,
      });
      setOtpModalOpen(false);
      setOtpCode("");
      await completeSignup(data.verificationToken);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPlan) return;
    if (!/^\d{4}$/.test(form.password)) {
      setError("Please enter a 4-digit numeric PIN (0-9).");
      return;
    }
    setError(null);

    const normalizedEmail = form.email.trim().toLowerCase();
    if (verifiedEmailState && verifiedEmailState.email === normalizedEmail) {
      await completeSignup(verifiedEmailState.token);
      return;
    }

    setLoading(true);
    await sendSignupOtp();
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#fafaf8] lg:flex-row">
      {/* Left Plan & Live Pricing Summary Rail (35% desktop width) */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#121312] px-6 py-7 text-white lg:w-[35%] lg:max-w-[440px] lg:shrink-0 lg:px-9 lg:py-9">
        <div className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-[#7c9a4d]/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-64 w-64 rounded-full bg-[#7c9a4d]/10 blur-3xl" />

        <div className="relative flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <span className="text-lg font-bold tracking-tight">
              Duocore{" "}
              <span className="ml-0.5 font-script text-[1.14em] font-normal tracking-[0.03em] text-[#a8c673]">
                StayOS
              </span>
            </span>
          </Link>

          <Link
            href="/pricing"
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-stone-300 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-3 w-3" /> Plans
          </Link>
        </div>

        {/* Interactive Plan Switcher & Live Order Card */}
        <div className="relative my-6 space-y-5 lg:my-0">
          {/* Quick Plan Switcher Pills */}
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
            {PRICING_PLANS.map((p) => {
              const active = p.id === selectedPlan.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => switchPlanInUrl(p.id)}
                  className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#7c9a4d] text-white shadow-sm"
                      : "text-stone-400 hover:bg-white/5 hover:text-stone-200"
                  }`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#7c9a4d]/40 bg-[#7c9a4d]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a8c673]">
                <Sparkles className="h-2.5 w-2.5" />
                {selectedPlan.name} &bull; {safeHotels} Hotel
                {safeHotels > 1 ? "s" : ""}
              </span>
              {appliedCoupon && (
                <span className="rounded-full bg-[#7c9a4d] px-2 py-0.5 text-[10px] font-bold text-white">
                  {appliedCoupon.discountPercent}% OFF
                </span>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
              <span className="font-mono text-3xl font-extrabold tracking-tight text-white xl:text-4xl">
                {formatINR(finalInr)}
              </span>
              {appliedCoupon && (
                <span className="font-mono text-sm text-stone-500 line-through">
                  {formatINR(originalInr)}
                </span>
              )}
            </div>

            <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-xs text-stone-400">
              <div className="flex justify-between">
                <span>
                  {formatINR(selectedPlan.priceInr)} &times; {safeHotels} hotel
                  {safeHotels > 1 ? "s" : ""}
                </span>
                <span className="font-mono text-stone-300">
                  {formatINR(originalInr)}
                </span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-[#a8c673]">
                  <span>Coupon ({appliedCoupon.code})</span>
                  <span className="font-mono font-semibold">
                    -{formatINR(discountInr)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-stone-300">
                <span>Included Access</span>
                <span className="font-semibold text-white">
                  {safeHotels} Login{safeHotels > 1 ? "s" : ""} (1/hotel)
                </span>
              </div>
            </div>
          </div>

          <ul className="hidden space-y-2 text-xs text-stone-300 lg:block">
            {selectedPlan.features.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#a8c673]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative hidden items-center gap-2 text-[11px] text-stone-400 lg:flex">
          <ShieldCheck className="h-4 w-4 text-[#a8c673]" />
          <span>
            {BYPASS_RAZORPAY_CHECKOUT || finalInr <= 0
              ? "Instant workspace activation • Strict per-hotel isolation"
              : "Secured by Razorpay Checkout • 365-day annual license"}
          </span>
        </div>
      </aside>

      {/* Right Wide Form Area (65% desktop width, wide horizontal grid to minimize vertical height) */}
      <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8 lg:px-12 lg:py-8">
        <div className="w-full max-w-3xl rounded-3xl border border-stone-200/90 bg-white p-6 shadow-[0_20px_50px_-24px_rgba(18,19,18,0.16)] sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-5">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
                Create Organization Account
              </h1>
              <p className="mt-1 text-sm text-[#5a5f58]">
                Configure your group workspace and hotel seats in under a
                minute.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cde0ad] bg-[#f2f6ea] px-3 py-1 text-[11px] font-bold text-[#536c2c]">
              1 Login / Hotel
            </span>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            autoComplete="off"
            className="mt-5 space-y-4"
          >
            {/* Row 1: Organization Name (7 cols) + Number of Hotels (5 cols) */}
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Organization / Hotel Group Name *
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                  <input
                    type="text"
                    required
                    value={form.organizationName}
                    onChange={(e) =>
                      setForm({ ...form, organizationName: e.target.value })
                    }
                    placeholder="e.g., Royal Palm Hospitality"
                    className="h-10.5 w-full rounded-xl border border-stone-300 bg-white pr-3.5 pl-10 text-sm text-[#121312] outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                  />
                </div>
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="hotel-count-input"
                  className="mb-1.5 block text-xs font-semibold text-stone-700"
                >
                  Number of Hotels *{" "}
                  <span className="font-normal text-stone-400">
                    ({safeHotels} login{safeHotels > 1 ? "s" : ""})
                  </span>
                </label>
                <div className="flex h-10.5 items-center justify-between rounded-xl border border-stone-300 bg-[#fafaf8] px-1.5 focus-within:border-[#7c9a4d] focus-within:ring-2 focus-within:ring-[#7c9a4d]/15">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        hotelCount: Math.max(1, prev.hotelCount - 1),
                      }))
                    }
                    aria-label="Decrease hotels"
                    className="flex h-8 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 shadow-2xs transition hover:bg-stone-100"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <div className="flex items-baseline gap-1.5">
                    <input
                      id="hotel-count-input"
                      type="number"
                      min={1}
                      max={500}
                      required
                      value={form.hotelCount}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          hotelCount: normalizeHotelCount(e.target.value),
                        })
                      }
                      className="w-12 bg-transparent text-center font-mono text-sm font-bold text-[#121312] outline-none"
                    />
                    <span className="text-xs font-medium text-stone-500">
                      hotel{safeHotels > 1 ? "s" : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        hotelCount: Math.min(500, prev.hotelCount + 1),
                      }))
                    }
                    aria-label="Increase hotels"
                    className="flex h-8 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 shadow-2xs transition hover:bg-stone-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Row 2: Full Name (6 cols) + Unified Country Code & Phone (6 cols) */}
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Your Full Name *
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Aarav Sharma"
                    className="h-10.5 w-full rounded-xl border border-stone-300 bg-white pr-3.5 pl-10 text-sm text-[#121312] outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                  />
                </div>
              </div>

              <div className="sm:col-span-6">
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Phone Number
                </label>
                <div className="flex h-10.5 overflow-hidden rounded-xl border border-stone-300 bg-white transition focus-within:border-[#7c9a4d] focus-within:ring-2 focus-within:ring-[#7c9a4d]/15">
                  <CustomSelect
                    variant="embedded"
                    ariaLabel="Country code"
                    value={form.countryCode}
                    onChange={(code) => setForm({ ...form, countryCode: code })}
                    className="h-full w-[132px] shrink-0 border-r border-stone-200"
                    options={COUNTRY_CODES.map((c) => ({
                      value: c.code,
                      label: c.label,
                    }))}
                  />
                  <input
                    type="tel"
                    autoComplete="off"
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    placeholder="98765 43210"
                    className="h-full w-full bg-white px-3 text-sm text-[#121312] outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Work Email (6 cols) + Password (6 cols) */}
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Work Email *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                  <input
                    type="email"
                    name="signup_work_email"
                    autoComplete="off"
                    data-lpignore="true"
                    data-form-type="other"
                    readOnly={!emailUnlocked}
                    onPointerDown={() => setEmailUnlocked(true)}
                    onFocus={() => setEmailUnlocked(true)}
                    required
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    placeholder="owner@royalpalm.in"
                    className="h-10.5 w-full rounded-xl border border-stone-300 bg-white pr-3.5 pl-10 text-sm text-[#121312] outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                  />
                </div>
              </div>

              <div className="sm:col-span-6">
                <PhonePePinField
                  value={form.password}
                  onChange={(next) => setForm({ ...form, password: next })}
                  label="4-Digit Login PIN"
                  required
                  modalTitle="Set 4-Digit Login PIN"
                  modalSubtitle={form.email || form.organizationName || undefined}
                />
              </div>
            </div>

            {/* Row 4: Coupon Code (6 cols) + Payable Total & Primary CTA (6 cols) */}
            <div className="grid items-end gap-4 border-t border-stone-100 pt-4 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Coupon Code{" "}
                  <span className="font-normal text-stone-400">(Optional)</span>
                </label>
                {appliedCoupon ? (
                  <div className="flex h-11 items-center justify-between gap-2 rounded-xl border border-[#cde0ad] bg-[#f2f6ea] px-3 text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <Tag className="h-3.5 w-3.5 shrink-0 text-[#536c2c]" />
                      <span className="font-mono font-bold text-[#121312]">
                        {appliedCoupon.code}
                      </span>
                      <span className="truncate font-semibold text-[#536c2c]">
                        (-{appliedCoupon.discountPercent}%)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-stone-600 transition hover:bg-white"
                    >
                      <X className="h-3 w-3" /> Remove
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex h-11 items-center rounded-xl border border-stone-300 bg-white p-1 transition focus-within:border-[#7c9a4d] focus-within:ring-2 focus-within:ring-[#7c9a4d]/15">
                      <Tag className="ml-2.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                      <input
                        type="text"
                        autoComplete="off"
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
                        placeholder="Promo code"
                        className="w-full bg-transparent px-2.5 font-mono text-xs uppercase text-[#121312] outline-none"
                      />
                      <button
                        type="button"
                        disabled={couponBusy}
                        onClick={handleApplyCoupon}
                        className="h-8 shrink-0 rounded-lg bg-stone-900 px-3 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:opacity-60"
                      >
                        {couponBusy ? "..." : "Apply"}
                      </button>
                    </div>
                    {couponError && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {couponError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="sm:col-span-6">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-600">
                    Total Payable ({safeHotels} hotel
                    {safeHotels > 1 ? "s" : ""})
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    {appliedCoupon && (
                      <span className="font-mono text-[11px] text-stone-400 line-through">
                        {formatINR(originalInr)}
                      </span>
                    )}
                    <span className="font-mono text-sm font-bold text-[#121312]">
                      {formatINR(finalInr)}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#121312] px-5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-stone-800 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {BYPASS_RAZORPAY_CHECKOUT || finalInr <= 0
                        ? "Creating Account..."
                        : "Opening Razorpay..."}
                    </>
                  ) : BYPASS_RAZORPAY_CHECKOUT || finalInr <= 0 ? (
                    <>
                      <span>Create Account &amp; Continue</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-4 w-4 text-[#a8c673]" />
                      <span>Create Account &amp; Pay</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {!BYPASS_RAZORPAY_CHECKOUT && (
            <Script
              src={RAZORPAY_CHECKOUT_SCRIPT_URL}
              strategy="afterInteractive"
            />
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-4 text-xs text-[#5a5f58]">
            <span>
              {BYPASS_RAZORPAY_CHECKOUT || finalInr <= 0
                ? "Instant activation while Razorpay verification is in progress."
                : "Razorpay checkout opens right here on this page."}
            </span>
            <span>
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-[#648237] hover:underline"
              >
                Log in
              </Link>
            </span>
          </div>
        </div>
      </main>

      {otpModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => !otpBusy && setOtpModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <PhonePePinPad
              value={otpCode}
              onChange={(next) => {
                setOtpCode(next);
                if (otpError) setOtpError(null);
              }}
              onBack={() => {
                setOtpModalOpen(false);
                setOtpCode("");
                setOtpError(null);
              }}
              onSubmit={handleVerifySignupOtp}
              title="Verify Email OTP"
              subtitle={`4-digit code sent to ${form.email.trim()}`}
              submitting={otpBusy}
              error={otpError}
              submitLabel="Verify & Continue"
              backLabel="Edit Details"
            />

            <div className="mt-3 flex items-center justify-center text-xs text-[#5a5f58]">
              {resendCooldown > 0 ? (
                <span>Resend OTP in {resendCooldown}s</span>
              ) : (
                <button
                  type="button"
                  disabled={otpBusy}
                  onClick={() => void sendSignupOtp()}
                  className="font-semibold text-[#648237] hover:underline disabled:opacity-50"
                >
                  Resend OTP
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fafaf8]" />}>
      <SignupForm />
    </Suspense>
  );
}
