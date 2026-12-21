"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Building2, ArrowRight, Menu, X } from "lucide-react";
import { useState } from "react";

export function Navbar() {
  const { data: session } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-stone-200/80 bg-[#fafaf8]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#121312] text-[#a8c673] shadow-sm">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-base font-bold tracking-tight text-[#121312]">
              Duocore{" "}
              <span className="ml-0.5 font-script text-[1.14em] font-normal tracking-[0.03em] text-[#648237]">
                StayOS
              </span>
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-stone-500">
              Multi-Hotel PMS
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-8 text-sm font-medium text-stone-600 md:flex">
          <Link href="/#features" className="transition hover:text-[#121312]">
            Features
          </Link>
          <Link href="/#workflow" className="transition hover:text-[#121312]">
            Live Flow
          </Link>
          <Link href="/#multi-hotel" className="transition hover:text-[#121312]">
            Multi-Hotel Scale
          </Link>
          <Link href="/pricing" className="transition hover:text-[#121312]">
            Pricing
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {session?.user ? (
            <Link
              href={
                session.user.isSuperAdmin
                  ? "/superadmin"
                  : session.user.role === "ORG_ADMIN"
                    ? "/dashboard/reports"
                    : "/dashboard"
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#121312] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2a2c2a]"
            >
              Open Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-100"
              >
                Log in
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#121312] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2a2c2a]"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 md:hidden"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-stone-200 bg-[#fafaf8] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-stone-700">
            <Link
              href="/#features"
              onClick={() => setMobileOpen(false)}
              className="py-1.5"
            >
              Features
            </Link>
            <Link
              href="/#workflow"
              onClick={() => setMobileOpen(false)}
              className="py-1.5"
            >
              Live Flow
            </Link>
            <Link
              href="/#multi-hotel"
              onClick={() => setMobileOpen(false)}
              className="py-1.5"
            >
              Multi-Hotel Scale
            </Link>
            <Link
              href="/pricing"
              onClick={() => setMobileOpen(false)}
              className="py-1.5"
            >
              Pricing
            </Link>
            <hr className="border-stone-200" />
            {session?.user ? (
              <Link
                href={
                  session.user.isSuperAdmin
                    ? "/superadmin"
                    : session.user.role === "ORG_ADMIN"
                      ? "/dashboard/reports"
                      : "/dashboard"
                }
                className="rounded-lg bg-[#121312] px-4 py-2.5 text-center font-semibold text-white hover:bg-[#2a2c2a]"
              >
                Open Dashboard
              </Link>
            ) : (
              <div className="flex flex-col gap-2">
                <Link
                  href="/login"
                  className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-center font-semibold text-stone-700"
                >
                  Log in
                </Link>
                <Link
                  href="/pricing"
                  className="rounded-lg bg-[#121312] px-4 py-2.5 text-center font-semibold text-white hover:bg-[#2a2c2a]"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
