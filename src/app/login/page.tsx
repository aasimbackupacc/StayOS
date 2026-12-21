"use client";

import { useState } from "react";
import Link from "next/link";
import { getSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Lock, Mail, ArrowRight } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    if (res?.error) {
      setLoading(false);
      setError(
        res.code === "RATE_LIMITED"
          ? "Too many failed login attempts. Please wait 15 minutes before trying again."
          : "Invalid email or password. Please try again."
      );
      return;
    }

    const session = await getSession();
    const target = session?.user?.isSuperAdmin
      ? "/superadmin"
      : session?.user?.role === "ORG_ADMIN"
        ? "/dashboard/reports"
        : "/dashboard";

    router.push(target);
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-[#fafaf8]">
      {/* Left Brand Panel */}
      <div className="hidden w-1/2 flex-col justify-between bg-[#121312] p-12 text-white lg:flex">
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

        <div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Welcome back to{" "}
            <span className="font-serif font-normal italic text-[#a8c673]">
              calm
            </span>{" "}
            hotel operations.
          </h1>
          <p className="mt-4 max-w-md text-base text-stone-400">
            Sign in to manage live room occupancy, tablet guest check-ins, GST
            checkouts, and consolidated multi-property reports.
          </p>
        </div>

        <p className="text-xs text-stone-500">
          Duocore StayOS • Production Multi-Tenant PMS
        </p>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
          <div className="mb-8">
            <Link
              href="/"
              className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-[#121312] lg:hidden"
            >
              <Building2 className="h-5 w-5 text-[#7c9a4d]" />
              <span>
                Duocore{" "}
                <span className="ml-0.5 font-script text-[1.14em] font-normal tracking-[0.03em] text-[#648237]">
                  StayOS
                </span>
              </span>
            </Link>
            <h2 className="text-2xl font-bold text-[#121312]">Sign in</h2>
            <p className="mt-1 text-sm text-[#5a5f58]">
              Enter your hotel staff email &amp; 4-digit PIN, or admin password.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                Work Email
              </label>
              <div className="relative">
                <Mail className="absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@hotelgroup.com"
                  className="w-full rounded-xl border border-stone-300 py-2.5 pr-4 pl-10 text-sm text-[#121312] outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                Password / 4-Digit PIN
              </label>
              <div className="relative">
                <Lock className="absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password or 4-digit PIN"
                  className="w-full rounded-xl border border-stone-300 py-2.5 pr-4 pl-10 text-sm text-[#121312] outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#121312] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign In to StayOS
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#5a5f58]">
            New hotel group?{" "}
            <Link
              href="/pricing"
              className="font-semibold text-[#648237] hover:underline"
            >
              Select a plan &amp; get started
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
