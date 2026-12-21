"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowRight, Building2, Menu, X } from "lucide-react";
import { useState } from "react";

export function LandingNavbar() {
  const { data: session } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardHref = session?.user?.isSuperAdmin
    ? "/superadmin"
    : session?.user?.role === "ORG_ADMIN"
      ? "/dashboard/reports"
      : "/dashboard";

  return (
    <div className="sticky top-0 z-50 px-4 pt-3.5 sm:px-6 lg:px-8">
      <header className="mx-auto max-w-7xl rounded-2xl border border-white/10 bg-[#121312]/95 px-5 py-3 text-white shadow-lg shadow-black/10 backdrop-blur-md sm:px-7">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <span className="text-base font-semibold tracking-tight text-white sm:text-lg">
              Duocore{" "}
              <span className="ml-0.5 font-script text-[1.14em] font-normal tracking-[0.03em] text-[#a8c673]">
                StayOS
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-stone-300 md:flex">
            <Link href="/#features" className="transition hover:text-white">
              Features
            </Link>
            <Link href="/#product" className="transition hover:text-white">
              Product
            </Link>
            <Link href="/#workflow" className="transition hover:text-white">
              Live Flow
            </Link>
            <Link href="/pricing" className="transition hover:text-white">
              Pricing
            </Link>
            {session?.user ? (
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#6c8a3f]"
              >
                Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="transition hover:text-white">
                  Log in
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#121312] transition hover:bg-stone-200"
                >
                  Get Started
                </Link>
              </>
            )}
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="rounded-xl p-2 text-stone-300 hover:bg-white/10 hover:text-white md:hidden"
            aria-label="Toggle menu"
          >
            {mobileOpen ? (
              <X className="h-6 w-6" />
            ) : (
              <Menu className="h-6 w-6" />
            )}
          </button>
        </div>

        {mobileOpen && (
          <div className="mt-3.5 border-t border-white/10 pt-3.5 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-stone-300">
              <Link
                href="/#features"
                onClick={() => setMobileOpen(false)}
                className="py-1 hover:text-white"
              >
                Features
              </Link>
              <Link
                href="/#product"
                onClick={() => setMobileOpen(false)}
                className="py-1 hover:text-white"
              >
                Product
              </Link>
              <Link
                href="/#workflow"
                onClick={() => setMobileOpen(false)}
                className="py-1 hover:text-white"
              >
                Live Flow
              </Link>
              <Link
                href="/pricing"
                onClick={() => setMobileOpen(false)}
                className="py-1 hover:text-white"
              >
                Pricing
              </Link>
              <hr className="border-white/10" />
              {session?.user ? (
                <Link
                  href={dashboardHref}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-center font-semibold text-white"
                >
                  Open Dashboard
                </Link>
              ) : (
                <div className="flex gap-2.5">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-xl border border-white/15 px-4 py-2.5 text-center font-semibold text-white"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/pricing"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-xl bg-white px-4 py-2.5 text-center font-semibold text-[#121312]"
                  >
                    Get Started
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
