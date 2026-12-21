"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Minus,
  Plus,
} from "lucide-react";
import {
  PRICING_PLANS,
  calculatePlanTotalInr,
  getPlanById,
  normalizeHotelCount,
} from "@/lib/plans";
import { formatINR } from "@/lib/utils";

const COUNTRY_CODES = [
  { code: "+91", label: "India (+91)" },
  { code: "+971", label: "UAE (+971)" },
  { code: "+1", label: "USA / Canada (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+65", label: "Singapore (+65)" },
  { code: "+61", label: "Australia (+61)" },
  { code: "+966", label: "Saudi Arabia (+966)" },
  { code: "+974", label: "Qatar (+974)" },
  { code: "+977", label: "Nepal (+977)" },
  { code: "+94", label: "Sri Lanka (+94)" },
  { code: "+880", label: "Bangladesh (+880)" },
  { code: "+66", label: "Thailand (+66)" },
  { code: "+60", label: "Malaysia (+60)" },
  { code: "+49", label: "Germany (+49)" },
  { code: "+33", label: "France (+33)" },
];

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedPlan = getPlanById(searchParams.get("plan"));
  const initialHotels = normalizeHotelCount(searchParams.get("hotels"));

  const [form, setForm] = useState({
    organizationName: "",
    hotelCount: initialHotels,
    name: "",
    countryCode: "+91",
    phone: "",
    email: "",
    password: "",
  });
  const [emailUnlocked, setEmailUnlocked] = useState(false);
  const [passwordUnlocked, setPasswordUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hard UI guard: nobody can create an account without choosing one of the 3 plans first.
  if (!selectedPlan) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#fafaf8] px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-3xl rounded-3xl border border-stone-200 bg-white p-8 shadow-sm sm:p-10">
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
  const totalPayableInr = calculatePlanTotalInr(selectedPlan, safeHotels);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPlan) return;
    setError(null);
    setLoading(true);

    try {
      const formattedPhone = form.phone.trim()
        ? `${form.countryCode} ${form.phone.trim()}`
        : undefined;

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlan.id,
          hotelCount: safeHotels,
          organizationName: form.organizationName,
          name: form.name,
          phone: formattedPhone,
          email: form.email,
          password: form.password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not create account");
      }

      await signIn("credentials", {
        email: form.email,
        password: form.password,
        redirect: false,
      });

      router.push(
        `/pricing?plan=${selectedPlan.id}&hotels=${safeHotels}&checkout=1`
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#fafaf8]">
      <div className="hidden w-5/12 flex-col justify-between bg-[#121312] p-12 text-white lg:flex">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10">
            <Building2 className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">
            Duocore{" "}
            <span className="ml-0.5 font-script text-[1.14em] font-normal tracking-[0.03em] text-[#a8c673]">
              StayOS
            </span>
          </span>
        </Link>

        <div className="space-y-6">
          <div>
            <span className="inline-flex rounded-full border border-[#7c9a4d]/40 bg-[#7c9a4d]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#a8c673]">
              Selected Plan &bull; {safeHotels} Hotel
              {safeHotels > 1 ? "s" : ""}
            </span>
            <h2 className="mt-3 text-3xl font-bold leading-tight tracking-tight">
              {selectedPlan.name}{" "}
              <span className="font-mono text-[#a8c673]">
                {formatINR(totalPayableInr)}
              </span>
            </h2>
            <p className="mt-1.5 font-mono text-xs text-stone-400">
              {formatINR(selectedPlan.priceInr)} / hotel &times; {safeHotels}{" "}
              hotel{safeHotels > 1 ? "s" : ""} ({safeHotels} login
              {safeHotels > 1 ? "s" : ""})
            </p>
            <p className="mt-2.5 text-sm text-stone-300">
              {selectedPlan.tagline}
            </p>
          </div>

          <ul className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm text-stone-300">
            {selectedPlan.features.map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#a8c673]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-400 transition hover:text-white"
          >
            Change selected plan &rarr;
          </Link>
        </div>

        <p className="text-xs text-stone-500">
          Duocore StayOS &bull; Secured by Razorpay Checkout
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#cde0ad] bg-[#f2f6ea] px-4 py-2.5 text-xs">
            <div>
              <span className="font-bold text-[#121312]">
                {selectedPlan.name} Plan
              </span>
              <span className="text-stone-600">
                {" "}
                &bull; {safeHotels} Hotel{safeHotels > 1 ? "s" : ""} (
                {formatINR(totalPayableInr)})
              </span>
            </div>
            <Link
              href="/pricing"
              className="font-semibold text-[#536c2c] hover:underline"
            >
              Change Plan
            </Link>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-bold text-[#121312]">
              Create Organization Account
            </h1>
            <p className="mt-1 text-sm text-[#5a5f58]">
              Each hotel gets 1 dedicated login. Total adjusts automatically as
              you enter your hotel count.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Organization / Hotel Group Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.organizationName}
                  onChange={(e) =>
                    setForm({ ...form, organizationName: e.target.value })
                  }
                  placeholder="e.g., Royal Palm Hospitality"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-[#fafaf8] px-4 py-3">
                  <div>
                    <label
                      htmlFor="hotel-count-input"
                      className="block text-xs font-semibold text-stone-700"
                    >
                      Number of Hotels *
                    </label>
                    <p className="text-[11px] text-stone-500">
                      1 login per hotel &bull; {formatINR(selectedPlan.priceInr)}
                      /hotel
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          hotelCount: Math.max(1, prev.hotelCount - 1),
                        }))
                      }
                      aria-label="Decrease hotels"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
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
                      className="h-8 w-16 rounded-lg border border-stone-300 bg-white text-center font-mono text-sm font-bold text-[#121312] outline-none focus:border-[#7c9a4d]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          hotelCount: Math.min(500, prev.hotelCount + 1),
                        }))
                      }
                      aria-label="Increase hotels"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Your Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Aarav Sharma"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Phone Number
                </label>
                <div className="flex gap-2">
                  <select
                    aria-label="Country code"
                    value={form.countryCode}
                    onChange={(e) =>
                      setForm({ ...form, countryCode: e.target.value })
                    }
                    className="w-40 shrink-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-[#121312] outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    autoComplete="off"
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    placeholder="98765 43210"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Work Email *
                </label>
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
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="owner@royalpalm.in"
                  className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Password (min 6 chars) *
                </label>
                <input
                  type="password"
                  name="signup_new_password"
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-form-type="other"
                  readOnly={!passwordUnlocked}
                  onPointerDown={() => setPasswordUnlocked(true)}
                  onFocus={() => setPasswordUnlocked(true)}
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                />
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 bg-[#fafaf8] px-4 py-3 text-xs">
              <div className="flex items-center justify-between text-stone-600">
                <span>
                  {selectedPlan.name} ({safeHotels} hotel
                  {safeHotels > 1 ? "s" : ""} &times;{" "}
                  {formatINR(selectedPlan.priceInr)})
                </span>
                <span className="font-mono text-sm font-bold text-[#121312]">
                  {formatINR(totalPayableInr)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#121312] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating Account...
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4 text-[#a8c673]" />
                  Continue to Razorpay ({formatINR(totalPayableInr)})
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[#5a5f58]">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-[#648237] hover:underline"
            >
              Log in
            </Link>
          </p>
        </div>
      </div>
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
