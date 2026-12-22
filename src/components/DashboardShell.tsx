"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import type { MemberRole } from "@prisma/client";
import {
  Activity,
  BarChart3,
  BedDouble,
  Building2,
  ClipboardCheck,
  CreditCard,
  LogIn,
  LogOut,
  Menu,
  Receipt,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Suspense, useState } from "react";
import { useIsCheckInPinned } from "@/lib/kiosk-pin";
import {
  AdminNotificationHeaderBell,
  AdminNotificationOverlays,
  AdminNotificationSidebarButton,
  AdminNotificationsProvider,
} from "@/components/AdminLogNotifications";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  accent?: "emerald";
};

type NavSection = {
  title: string;
  items: NavItem[];
};

const FRONT_DESK_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Room Board", icon: BedDouble },
  { href: "/dashboard/checkin", label: "New Check-In", icon: LogIn },
  {
    href: "/dashboard/pending-checkins",
    label: "Pending Check-Ins",
    icon: ClipboardCheck,
  },
  {
    href: "/dashboard?tab=checkouts",
    label: "Active Stays & Check-Out",
    icon: LogOut,
  },
  {
    href: "/dashboard/billing",
    label: "Billing & Invoices",
    icon: Receipt,
  },
];

function getNavSections(role: MemberRole): NavSection[] {
  if (role === "ORG_ADMIN") {
    return [
      {
        title: "Admin Console",
        items: [
          { href: "/dashboard/reports", label: "Admin Reports", icon: BarChart3 },
          { href: "/dashboard/billing", label: "Billing & Invoices", icon: Receipt },
          { href: "/dashboard/logs", label: "Active Logs", icon: Activity },
          { href: "/dashboard/hotels", label: "Manage Hotels", icon: Building2 },
          { href: "/dashboard/rooms", label: "Manage Rooms", icon: BedDouble },
          { href: "/dashboard/team", label: "Team & Logins", icon: Users },
          { href: "/dashboard/profile", label: "Update Profile", icon: UserCog },
          {
            href: "/pricing",
            label: "Upgrade Logins",
            icon: CreditCard,
            accent: "emerald",
          },
        ],
      },
    ];
  }

  if (role === "HOTEL_MANAGER") {
    return [
      {
        title: "Front Desk",
        items: FRONT_DESK_ITEMS,
      },
      {
        title: "Property Management",
        items: [
          { href: "/dashboard/reports", label: "Property Report", icon: BarChart3 },
        ],
      },
    ];
  }

  return [
    {
      title: "Front Desk",
      items: FRONT_DESK_ITEMS,
    },
  ];
}

function isNavItemActive(
  href: string,
  pathname: string,
  tab: string | null
): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard" && !tab;
  }
  if (href === "/dashboard?tab=checkouts") {
    return pathname === "/dashboard" && tab === "checkouts";
  }
  return pathname.startsWith(href);
}

function SidebarNav({
  sections,
  onNavigate,
}: {
  sections: NavSection[];
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");

  return (
    <nav className="mt-5 space-y-6">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-stone-500">
            {section.title}
          </p>
          <div className="space-y-1">
            {section.items.map((item) => {
              const active = isNavItemActive(item.href, pathname, tab);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-[#7c9a4d] text-white shadow-sm"
                      : item.accent === "emerald"
                        ? "text-[#a8c673] hover:bg-white/10 hover:text-[#c7de9f]"
                        : "text-stone-400 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function DashboardShell({
  user,
  children,
}: {
  user: {
    name?: string | null;
    email?: string | null;
    organizationName: string;
    organizationLogo?: string | null;
    role: MemberRole;
    assignedHotel: {
      id: string;
      name: string;
      code: string;
      city: string;
    } | null;
  };
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const isCheckInPinned = useIsCheckInPinned();
  const hideChromeForKiosk = isCheckInPinned && pathname === "/dashboard/checkin";
  const isAdmin = user.role === "ORG_ADMIN";
  const sections = getNavSections(user.role);

  const brandTitle = isAdmin
    ? "Duocore StayOS"
    : user.assignedHotel?.name || "Front Desk";
  const brandSubtitle = isAdmin
    ? user.organizationName
    : user.assignedHotel
      ? user.assignedHotel.city !== "-"
        ? user.assignedHotel.city
        : "Front Desk"
      : "No Property Assigned";

  const roleBadgeLabel = isAdmin
    ? "ORG ADMIN • ALL HOTELS"
    : user.role.replace("_", " ");

  const homeHref = isAdmin ? "/dashboard/reports" : "/dashboard";

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#121312] p-4 text-stone-200">
      <div>
        <Link href={homeHref} className="flex items-center gap-2.5 px-2 py-2">
          {isAdmin && user.organizationLogo ? (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-white p-0.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={user.organizationLogo}
                alt={user.organizationName}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white">
              <Building2 className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0 leading-tight">
            {isAdmin ? (
              <>
                <p className="truncate text-[15px] font-bold tracking-tight text-white">
                  {user.organizationName}
                </p>
                <p className="truncate text-[11px] font-medium text-stone-400">
                  Duocore{" "}
                  <span className="ml-0.5 font-script text-[1.12em] font-normal tracking-[0.03em] text-[#a8c673]">
                    StayOS
                  </span>
                </p>
              </>
            ) : (
              <>
                <p className="truncate text-sm font-bold text-white">
                  {brandTitle}
                </p>
                <p className="truncate text-[11px] text-stone-400">
                  {brandSubtitle}
                </p>
              </>
            )}
          </div>
        </Link>

        {isAdmin && (
          <AdminNotificationSidebarButton
            onBeforeOpen={() => setSidebarOpen(false)}
          />
        )}

        <Suspense fallback={<div className="mt-5 space-y-2 px-3" />}>
          <SidebarNav
            sections={sections}
            onNavigate={() => setSidebarOpen(false)}
          />
        </Suspense>
      </div>

      <div className="border-t border-white/10 pt-4">
        <div className="px-2 pb-3">
          <p className="truncate text-xs font-semibold text-white">
            {user.name}
          </p>
          <p className="truncate text-[11px] text-stone-400">{user.email}</p>
          <span className="mt-1.5 inline-block rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#a8c673]">
            {roleBadgeLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-stone-400 transition hover:bg-white/10 hover:text-rose-400"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  if (hideChromeForKiosk) {
    return (
      <div className="min-h-screen bg-[#fafaf8] p-3 sm:p-6 lg:p-8">
        {children}
      </div>
    );
  }

  const shell = (
    <div className="flex min-h-screen bg-[#fafaf8]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto">
        {navContent}
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-72 max-w-[82vw] overflow-y-auto shadow-2xl">
            {navContent}
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-stone-200 bg-white/95 px-3.5 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
          >
            {sidebarOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>

          <Link
            href={homeHref}
            className="flex min-w-0 items-center gap-2 px-2"
          >
            {isAdmin && user.organizationLogo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={user.organizationLogo}
                alt={user.organizationName}
                className="h-7 w-7 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-0.5"
              />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#f2f6ea] text-[#536c2c]">
                <Building2 className="h-4 w-4" />
              </span>
            )}
            <span className="truncate text-sm font-bold text-[#121312]">
              {isAdmin ? user.organizationName : brandTitle}
            </span>
          </Link>

          {isAdmin ? <AdminNotificationHeaderBell /> : <div className="w-9" />}
        </header>

        <main className="min-w-0 flex-1 p-3.5 pb-20 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>

      {isAdmin && <AdminNotificationOverlays />}
    </div>
  );

  if (isAdmin) {
    return (
      <AdminNotificationsProvider
        adminKey={user.email || user.organizationName}
      >
        {shell}
      </AdminNotificationsProvider>
    );
  }

  return shell;
}
