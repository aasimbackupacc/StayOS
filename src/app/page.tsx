import Link from "next/link";
import { LandingNavbar } from "@/components/LandingNavbar";
import { ScrollReveal } from "@/components/LandingInteractive";
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  PenTool,
  Radio,
  ShieldCheck,
  Sparkles,
  Tablet,
  Zap,
} from "lucide-react";

type ClientLogoItem = {
  id: string;
  name: string;
  src: string;
  sizeClass: string;
};

const TOP_CLIENT_LOGOS: ClientLogoItem[] = [
  {
    id: "rivanta",
    name: "Rivanta Suites & Banquets by Paradise Hospitality",
    src: "/images/clients/rivanta.png",
    sizeClass: "max-h-14 max-w-[175px]",
  },
  {
    id: "paradise",
    name: "Paradise Hotels & Resorts",
    src: "/images/clients/paradise.png",
    sizeClass: "max-h-14 max-w-[175px]",
  },
  {
    id: "winter-town-resort",
    name: "Winter Town Pure Veg Resort & Dining",
    src: "/images/clients/winter-town-resort.png",
    sizeClass: "max-h-16 max-w-[155px]",
  },
  {
    id: "jp-cottage",
    name: "J.P. Cottage Mahabaleshwar",
    src: "/images/clients/jp-cottage.png",
    sizeClass: "max-h-12 max-w-[185px]",
  },
  {
    id: "ritz-valley",
    name: "Ritz Valley",
    src: "/images/clients/ritz-valley.png",
    sizeClass: "max-h-15 max-w-[165px]",
  },
];

const BOTTOM_CLIENT_LOGOS: ClientLogoItem[] = [
  {
    id: "hotel-regency",
    name: "Hotel Regency",
    src: "/images/clients/hotel-regency.png",
    sizeClass: "max-h-12 max-w-[165px]",
  },
  {
    id: "treebo-trend",
    name: "Treebo Trend J.P. Cottage",
    src: "/images/clients/treebo-trend.png",
    sizeClass: "max-h-11 max-w-[190px]",
  },
  {
    id: "winter-town-script",
    name: "Winter Town",
    src: "/images/clients/winter-town-script.png",
    sizeClass: "max-h-15 max-w-[155px]",
  },
  {
    id: "rivanta-stay",
    name: "Rivanta Stay by StayVista",
    src: "/images/clients/rivanta-stay.png",
    sizeClass: "max-h-13 max-w-[170px]",
  },
];

const TOP_LOGO_HALF = [...TOP_CLIENT_LOGOS, ...TOP_CLIENT_LOGOS];
const BOTTOM_LOGO_HALF = [
  ...BOTTOM_CLIENT_LOGOS,
  ...BOTTOM_CLIENT_LOGOS,
  ...BOTTOM_CLIENT_LOGOS,
];

const MARQUEE_ITEMS = [
  "3-Step Tablet Kiosk",
  "Camera ID Capture + Flip",
  "Guest Digital Signature",
  "Pin Fullscreen Mode",
  "Pending Check-In Queue",
  "Instant Room Shifting",
  "Editable Stay Charges",
  "CGST + SGST Invoices",
  "Real-Time SSE Sync",
  "Per-Hotel Role Isolation",
  "Razorpay Seat Licensing",
  "CSV Multi-Hotel Exports",
];

const FEATURES = [
  {
    icon: Tablet,
    title: "3-Step Tablet Self-Check-In",
    desc: "Place a tablet at reception in Pinned Kiosk Mode (with confirmation to unpin). Guests enter only their details, capture ID via front/rear camera, and sign digitally.",
    badge: "Kiosk Ready",
  },
  {
    icon: ClipboardCheck,
    title: "Front Desk Room & Office Flow",
    desc: "Submitted tablet check-ins arrive in real time on the Pending Check-Ins queue. Staff verify signatures & IDs, pick a room, record lead source, and log advance payments.",
    badge: "2-Stage Sync",
  },
  {
    icon: ArrowLeftRight,
    title: "Shift Room & Live Charges",
    desc: "Need to move or upgrade a guest? Shift rooms in one click—old rooms become available immediately. Add, edit, or delete extra charges anytime before checkout.",
    badge: "Zero Friction",
  },
  {
    icon: LogOut,
    title: "Instant Check-Out & GST Bills",
    desc: "Calculate nights, extras, discounts, and split CGST + SGST automatically. Generate printable tax invoices and mark rooms available immediately on checkout.",
    badge: "GST Compliant",
  },
  {
    icon: Radio,
    title: "Real-Time Sync Across Devices",
    desc: "Server-Sent Events keep the guest tablet, front-desk workstations, and the admin command center updated instantaneously with zero manual page refreshes.",
    badge: "Live SSE",
  },
  {
    icon: KeyRound,
    title: "Strict Per-Hotel Isolation",
    desc: "Organization Admins view consolidated reports across all hotels. Front Desk logins are locked exclusively to their assigned property—zero cross-hotel data leaks.",
    badge: "Tenant Scoped",
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#121312]">
      <LandingNavbar />

      {/* Hero Section — Editorial Headline Centered Between Navbar & Static Showcase */}
      <section className="relative flex flex-col overflow-hidden bg-white lg:min-h-[calc(100svh-76px)]">
        <div className="mx-auto flex w-full max-w-7xl flex-1 items-center justify-center px-4 py-8 text-center sm:px-6 sm:py-10 lg:px-8 lg:pt-3 lg:pb-2">
          <h1 className="animate-fade-up text-4xl font-bold tracking-tight text-[#121312] sm:text-6xl lg:text-[clamp(3.6rem,7.8vh,5.15rem)] lg:leading-[1.08]">
            The operating system for{" "}
            <br className="hidden sm:inline" />
            modern{" "}
            <span className="ml-1 font-script font-normal tracking-[0.02em] text-[#7c9a4d]">
              hospitality
            </span>
          </h1>
        </div>

        {/* Full-Width Static Showcase & Meadow Composite */}
        <div
          id="product"
          className="animate-fade-up relative flex w-full shrink-0 justify-center [animation-delay:160ms]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-showcase.png"
            alt="Duocore StayOS dashboard preview"
            className="pointer-events-none block h-auto w-full select-none object-contain object-bottom lg:max-h-[calc(100svh-235px)]"
          />
        </div>
      </section>

      {/* Trusted Client Logos — Dual-Row Opposite Marquee */}
      <section className="border-t border-stone-200/80 bg-white py-12 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-center text-sm font-medium text-stone-500 sm:text-base">
            Trusted by{" "}
            <span className="font-semibold text-[#648237]">
              leading hospitality groups
            </span>{" "}
            running on Duocore StayOS
          </p>

          <div className="relative mt-6 overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
            {/* Soft horizontal edge fades */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-white via-white/90 to-transparent sm:w-24"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-white via-white/90 to-transparent sm:w-24"
            />

            {/* Top Row — Moving Left */}
            <div className="border-b border-stone-200/80">
              <div className="animate-marquee flex w-max">
                {[...TOP_LOGO_HALF, ...TOP_LOGO_HALF].map((logo, idx) => (
                  <div
                    key={`top-${logo.id}-${idx}`}
                    className="flex h-24 w-56 shrink-0 items-center justify-center border-r border-stone-200/80 bg-white px-6 py-4 transition hover:bg-[#fafaf8] sm:w-64"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={logo.src}
                      alt={logo.name}
                      className={`w-auto object-contain transition duration-300 hover:scale-[1.04] ${logo.sizeClass}`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Row — Moving Right (staggered column alignment) */}
            <div>
              <div className="animate-marquee-reverse -ml-24 flex w-max sm:-ml-32">
                {[...BOTTOM_LOGO_HALF, ...BOTTOM_LOGO_HALF].map((logo, idx) => (
                  <div
                    key={`bottom-${logo.id}-${idx}`}
                    className="flex h-24 w-56 shrink-0 items-center justify-center border-r border-stone-200/80 bg-white px-6 py-4 transition hover:bg-[#fafaf8] sm:w-64"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={logo.src}
                      alt={logo.name}
                      className={`w-auto object-contain transition duration-300 hover:scale-[1.04] ${logo.sizeClass}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capability Marquee Strip */}
      <div className="overflow-hidden border-y border-stone-200/80 bg-[#fafaf8] py-3.5">
        <div className="animate-marquee flex w-max items-center gap-8">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <div
              key={`${item}-${idx}`}
              className="flex items-center gap-2.5 text-xs font-semibold whitespace-nowrap text-stone-600"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#7c9a4d]" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Features Bento Grid */}
      <section
        id="features"
        className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8"
      >
        <ScrollReveal>
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cde0ad] bg-[#f2f6ea] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#536c2c]">
              <Sparkles className="h-3.5 w-3.5" />
              Thoughtful Hospitality Workflows
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#121312] sm:text-4xl">
              Everything your front desk &amp; owners need.{" "}
              <span className="font-script font-normal tracking-[0.02em] text-[#7c9a4d]">
                Nothing bloated.
              </span>
            </h2>
            <p className="mt-4 text-base text-[#5a5f58]">
              Designed for calm tablet check-ins, isolated single-hotel desk
              operations, and instant consolidated reporting across every
              property.
            </p>
          </div>
        </ScrollReveal>

        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((item, idx) => (
            <ScrollReveal key={item.title} delayMs={idx * 70}>
              <div className="group flex h-full flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs transition duration-300 hover:-translate-y-1 hover:border-[#7c9a4d]/60 hover:shadow-lg hover:shadow-stone-900/5">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-stone-600 transition group-hover:bg-[#f2f6ea] group-hover:text-[#536c2c]">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-[#121312]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5a5f58]">
                    {item.desc}
                  </p>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* Live End-to-End Flow Section */}
      <section
        id="workflow"
        className="border-y border-stone-200 bg-[#121312] py-20 text-white"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-[#a8c673]">
                Connected in Real Time
              </span>
              <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                From guest tablet to admin{" "}
                <span className="mx-1 font-script font-normal tracking-[0.02em] text-[#a8c673]">
                  command
                </span>{" "}
                in milliseconds
              </h2>
              <p className="mt-3 text-sm text-stone-400 sm:text-base">
                Each role sees only its own scope, while every action syncs live
                across connected devices.
              </p>
            </div>
          </ScrollReveal>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {[
              {
                step: "STAGE 01",
                title: "Guest Tablet Kiosk",
                subtitle: "Pinned on Reception Counter",
                icon: Camera,
                points: [
                  "3-part wizard: Details, Stay Dates & ID/Signature",
                  "Live camera capture with flip, preview & retake",
                  "Confirmation screen resets cleanly for next guest",
                ],
              },
              {
                step: "STAGE 02",
                title: "Isolated Front Desk",
                subtitle: "Dedicated Per-Hotel Login",
                icon: PenTool,
                points: [
                  "Pending queue alerts staff instantly via Live Sync",
                  "Assign rooms, lead source, tariff & advance payment",
                  "Shift rooms, edit charges & issue GST bills",
                ],
              },
              {
                step: "STAGE 03",
                title: "Org Admin Command",
                subtitle: "All Properties Under One Roof",
                icon: BarChart3,
                points: [
                  "Real-time revenue, occupancy & GST across hotels",
                  "Provision per-hotel Front Desk & Manager logins",
                  "One-click CSV exports & Razorpay seat scaling",
                ],
              },
            ].map((stage, idx) => (
              <ScrollReveal key={stage.step} delayMs={idx * 100}>
                <div className="group h-full rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:-translate-y-1 hover:border-[#7c9a4d]/50">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7c9a4d]/40 bg-[#7c9a4d]/15 px-3 py-1 font-mono text-[10px] font-bold text-[#b8d486]">
                      {stage.step}
                    </span>
                    <stage.icon className="h-5 w-5 text-stone-400 transition group-hover:text-[#a8c673]" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-white">
                    {stage.title}
                  </h3>
                  <p className="text-xs font-medium text-stone-400">
                    {stage.subtitle}
                  </p>
                  <ul className="mt-4 space-y-2.5 border-t border-white/10 pt-4 text-xs text-stone-300">
                    {stage.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9ab965]" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Hotel Scale Section */}
      <section
        id="multi-hotel"
        className="border-b border-stone-200 bg-[#fafaf8] py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <ScrollReveal>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#648237]">
                  Built for Speed &amp; Scale
                </span>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#121312] sm:text-4xl">
                  From your first hotel group to{" "}
                  <span className="ml-1 font-script font-normal tracking-[0.02em] text-[#7c9a4d]">
                    100+ properties
                  </span>
                </h2>
                <p className="mt-4 text-base leading-relaxed text-[#5a5f58]">
                  Every database query is tenant-isolated, indexed, and executed
                  in atomic PostgreSQL transactions—so room status never
                  conflicts even when multiple front-desk logins operate
                  simultaneously.
                </p>

                <dl className="mt-8 space-y-5">
                  {[
                    {
                      icon: Zap,
                      title: "Sub-100ms Front-Desk Operations",
                      desc: "Server-rendered views, live SSE updates, and lean transactions keep room boards and checkouts instant.",
                    },
                    {
                      icon: CreditCard,
                      title: "Razorpay Per-Login Licensing",
                      desc: "Buy 1, 5, 10, or 50+ logins directly from the pricing page and unlock capacity automatically.",
                    },
                    {
                      icon: ShieldCheck,
                      title: "Production-Grade Isolation",
                      desc: "Every hotel's rooms, guests, bookings, extra charges, and GST invoices are strictly scoped.",
                    },
                  ].map((point) => (
                    <div key={point.title} className="flex gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c]">
                        <point.icon className="h-5 w-5" />
                      </div>
                      <div>
                        <dt className="text-sm font-bold text-[#121312]">
                          {point.title}
                        </dt>
                        <dd className="mt-1 text-sm text-[#5a5f58]">
                          {point.desc}
                        </dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={120}>
              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
                <h3 className="text-lg font-bold text-[#121312]">
                  Go Live in 3 Simple Steps
                </h3>
                <div className="mt-6 space-y-4">
                  {[
                    {
                      step: "01",
                      title: "Select Logins & Pay via Razorpay",
                      desc: "Choose 5, 10, or custom logins on the Pricing page and activate instantly.",
                    },
                    {
                      step: "02",
                      title: "Add Hotels & Assign Staff Logins",
                      desc: "Register properties, set GST % & rooms, and issue isolated front-desk logins.",
                    },
                    {
                      step: "03",
                      title: "Pin Check-In Tablet & Track Reports",
                      desc: "Run live check-ins, room shifts, and GST checkouts while monitoring all hotels.",
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="group flex items-start gap-4 rounded-xl border border-stone-200 bg-[#fafaf8] p-4 transition hover:-translate-y-0.5 hover:border-[#7c9a4d]/50 hover:bg-white hover:shadow-md"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#121312] font-mono text-xs font-bold text-white transition group-hover:bg-[#7c9a4d]">
                        {item.step}
                      </span>
                      <div>
                        <h4 className="text-sm font-bold text-[#121312]">
                          {item.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-[#5a5f58]">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-3xl bg-[#121312] px-6 py-14 text-center text-white shadow-xl sm:px-12">
            <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#7c9a4d]/25 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[#7c9a4d]/15 blur-3xl" />
            <div className="relative">
              <FileSpreadsheet className="mx-auto h-8 w-8 text-[#a8c673]" />
              <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to elevate your{" "}
                <span className="mx-1 font-script font-normal tracking-[0.02em] text-[#a8c673]">
                  hospitality
                </span>{" "}
                operations?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-stone-300 sm:text-base">
                Pick one of our 3 plans starting at ₹21,999 with instant
                Razorpay activation across your hotel properties.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/pricing"
                  className="group inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-xs font-bold text-[#121312] shadow-sm transition hover:-translate-y-0.5 hover:bg-stone-100"
                >
                  <span>Choose a Plan &amp; Pay with Razorpay</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-6 py-3 text-xs font-semibold text-white transition hover:bg-white/10"
                >
                  Sign In to Existing Account
                </Link>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-stone-200 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-stone-500 sm:flex-row sm:px-6 lg:px-8">
          <p className="font-semibold text-stone-800">
            © 2026 Duocore StayOS. All rights reserved.
          </p>
          <div className="flex gap-6">
            <Link href="/pricing" className="hover:text-stone-900">
              Pricing
            </Link>
            <Link href="/login" className="hover:text-stone-900">
              Login
            </Link>
            <Link href="/pricing" className="hover:text-stone-900">
              Get Started
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
