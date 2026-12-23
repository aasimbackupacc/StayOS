"use client";

import { useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BedDouble,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Globe,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { formatDateShort, formatINR } from "@/lib/utils";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { CustomSelect } from "@/components/CustomSelect";

type SuperAdminHotel = {
  id: string;
  name: string;
  logoDataUrl: string | null;
  roomsCount: number;
  occupiedCount: number;
  bookingsCount: number;
  loginsCount: number;
  revenue: number;
};

type SuperAdminOrg = {
  id: string;
  name: string;
  logoUrl: string | null;
  billingEmail: string;
  phone: string | null;
  gstin: string | null;
  planName: string;
  subscriptionStatus: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELLED";
  maxHotels: number;
  maxLogins: number;
  totalRooms: number;
  occupiedRooms: number;
  totalRevenue: number;
  totalBookings: number;
  totalMembers: number;
  isProtectedSuperAdminOrg?: boolean;
  currentPeriodEnd: string | null;
  createdAt: string;
  hotels: SuperAdminHotel[];
};

type NavSectionId = "overview" | "organizations" | "hotels" | "subscriptions";

const NAV_ITEMS: {
  id: NavSectionId;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "overview", label: "Platform Overview", icon: LayoutDashboard },
  { id: "organizations", label: "Organizations", icon: Globe },
  { id: "hotels", label: "All Hotels", icon: Building2 },
  { id: "subscriptions", label: "Subscriptions & Plans", icon: CreditCard },
];

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "bg-[#f2f6ea] text-[#536c2c] border-[#cde0ad]",
  TRIAL: "bg-sky-50 text-sky-700 border-sky-200",
  PAST_DUE: "bg-amber-50 text-amber-800 border-amber-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

export function SuperAdminClient({
  superAdmin,
  initialOrganizations,
}: {
  superAdmin: { name: string; email: string };
  initialOrganizations: SuperAdminOrg[];
}) {
  const router = useRouter();
  const [organizations, setOrganizations] = useState<SuperAdminOrg[]>(
    initialOrganizations
  );
  const [activeTab, setActiveTab] = useState<NavSectionId>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [expandedIds, setExpandedIds] = useState<string[]>(() =>
    initialOrganizations.map((o) => o.id)
  );
  const [refreshing, setRefreshing] = useState(false);
  const [editingOrg, setEditingOrg] = useState<SuperAdminOrg | null>(null);
  const [editStatus, setEditStatus] =
    useState<SuperAdminOrg["subscriptionStatus"]>("ACTIVE");
  const [editMaxHotels, setEditMaxHotels] = useState(1);
  const [savingOrg, setSavingOrg] = useState(false);
  const [deletingOrg, setDeletingOrg] = useState<SuperAdminOrg | null>(null);
  const [deletingInFlight, setDeletingInFlight] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const syncStatus = useRealtimeSync(() => {
    refreshOrganizations();
  });

  async function refreshOrganizations() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/superadmin");
      if (res.ok) {
        const data = await res.json();
        setOrganizations(data.organizations || []);
      }
      router.refresh();
    } finally {
      setRefreshing(false);
    }
  }

  const filteredOrgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organizations.filter((org) => {
      if (statusFilter !== "ALL" && org.subscriptionStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        org.name.toLowerCase().includes(q) ||
        org.billingEmail.toLowerCase().includes(q) ||
        org.hotels.some((h) => h.name.toLowerCase().includes(q))
      );
    });
  }, [organizations, search, statusFilter]);

  const allHotels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organizations.flatMap((org) =>
      org.hotels
        .filter((h) => {
          if (
            statusFilter !== "ALL" &&
            org.subscriptionStatus !== statusFilter
          ) {
            return false;
          }
          if (!q) return true;
          return (
            h.name.toLowerCase().includes(q) ||
            org.name.toLowerCase().includes(q) ||
            org.billingEmail.toLowerCase().includes(q)
          );
        })
        .map((h) => ({
          ...h,
          orgName: org.name,
          orgStatus: org.subscriptionStatus,
          orgPlan: org.planName,
        }))
    );
  }, [organizations, search, statusFilter]);

  const totals = useMemo(() => {
    return organizations.reduce(
      (acc, org) => {
        acc.orgs += 1;
        acc.activeOrgs += org.subscriptionStatus === "ACTIVE" ? 1 : 0;
        acc.hotels += org.hotels.length;
        acc.rooms += org.totalRooms;
        acc.occupiedRooms += org.occupiedRooms;
        acc.bookings += org.totalBookings;
        acc.revenue += org.totalRevenue;
        acc.logins += org.totalMembers;
        return acc;
      },
      {
        orgs: 0,
        activeOrgs: 0,
        hotels: 0,
        rooms: 0,
        occupiedRooms: 0,
        bookings: 0,
        revenue: 0,
        logins: 0,
      }
    );
  }, [organizations]);

  function toggleExpand(orgId: string) {
    setExpandedIds((prev) =>
      prev.includes(orgId)
        ? prev.filter((id) => id !== orgId)
        : [...prev, orgId]
    );
  }

  function openManageModal(org: SuperAdminOrg) {
    setError(null);
    setEditStatus(org.subscriptionStatus);
    setEditMaxHotels(org.maxHotels);
    setEditingOrg(org);
  }

  function openDeleteModal(org: SuperAdminOrg) {
    if (org.isProtectedSuperAdminOrg) return;
    setError(null);
    setDeletingOrg(org);
  }

  async function confirmDeleteOrg() {
    if (!deletingOrg) return;
    setDeletingInFlight(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/superadmin", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: deletingOrg.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete organization");
        return;
      }
      const deletedName = deletingOrg.name;
      setOrganizations((prev) => prev.filter((o) => o.id !== deletingOrg.id));
      setDeletingOrg(null);
      setNotice(`Deleted organization "${deletedName}" and all its associated data.`);
      await refreshOrganizations();
    } catch {
      setError("Network error while deleting organization.");
    } finally {
      setDeletingInFlight(false);
    }
  }

  async function saveOrgChanges(e: React.FormEvent) {
    e.preventDefault();
    if (!editingOrg) return;
    setSavingOrg(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/superadmin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: editingOrg.id,
          subscriptionStatus: editStatus,
          maxHotels: Number(editMaxHotels),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update organization");
        return;
      }
      setNotice(`Updated ${editingOrg.name} (${editStatus}, ${editMaxHotels} hotels quota).`);
      setEditingOrg(null);
      await refreshOrganizations();
    } catch {
      setError("Network error while updating organization.");
    } finally {
      setSavingOrg(false);
    }
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#121312] p-4 text-stone-200">
      <div>
        <div className="flex items-center gap-2.5 px-2 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white">
            <ShieldCheck className="h-5 w-5 text-[#a8c673]" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              Duocore{" "}
              <span className="ml-0.5 font-script text-[1.12em] font-normal tracking-[0.03em] text-[#a8c673]">
                StayOS
              </span>
            </p>
            <p className="truncate text-[11px] text-stone-400">
              Super Admin Console
            </p>
          </div>
        </div>

        <nav className="mt-7 space-y-6">
          <div>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-stone-500">
              Platform Control
            </p>
            <div className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? "bg-[#7c9a4d] text-white shadow-sm"
                        : "text-stone-400 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      </div>

      <div className="border-t border-white/10 pt-4">
        <div className="px-2 pb-3">
          <p className="truncate text-xs font-semibold text-white">
            {superAdmin.name}
          </p>
          <p className="truncate text-[11px] text-stone-400">
            {superAdmin.email}
          </p>
          <span className="mt-1.5 inline-block rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#a8c673]">
            PLATFORM SUPER ADMIN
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

  return (
    <div className="flex min-h-screen bg-[#fafaf8] text-[#121312]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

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
          <span className="text-sm font-bold text-[#121312]">
            Duocore{" "}
            <span className="font-script font-normal text-[#648237]">
              StayOS
            </span>{" "}
            • Super Admin
          </span>
          <div className="w-9" />
        </header>

        <main className="min-w-0 flex-1 space-y-6 p-3.5 pb-20 sm:p-6 lg:p-8">
          {/* Page Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
                {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
              </h1>
              <p className="text-sm text-[#5a5f58]">
                Monitor all registered hotel groups, properties, room inventory,
                and active subscriptions.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  syncStatus === "live"
                    ? "border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c]"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    syncStatus === "live"
                      ? "animate-pulse bg-[#7c9a4d]"
                      : "bg-amber-500"
                  }`}
                />
                {syncStatus === "live" ? "Live Sync" : "Reconnecting"}
              </span>

              <button
                type="button"
                disabled={refreshing}
                onClick={refreshOrganizations}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#121312] shadow-xs hover:bg-stone-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>
          </div>

          {notice && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#cde0ad] bg-[#f2f6ea] p-3 text-xs font-semibold text-[#536c2c]">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {notice}
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-[11px] font-bold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* Platform KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-5">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Organizations</span>
                <Globe className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {totals.orgs}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {totals.activeOrgs} active paid
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Total Hotels</span>
                <Building2 className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {totals.hotels}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Across all hotel groups
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Rooms &amp; Occupancy</span>
                <BedDouble className="h-4 w-4 text-stone-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {totals.rooms}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {totals.occupiedRooms} occupied right now
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Total Stays</span>
                <CalendarCheck className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {totals.bookings}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {totals.logins} active logins
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Platform Billed</span>
                <IndianRupee className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {formatINR(totals.revenue)}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                All checkout GST invoices
              </p>
            </div>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="relative min-w-64 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search organization, email, or hotel name..."
                className="w-full rounded-xl border border-stone-200 bg-[#fafaf8] py-2 pr-3 pl-9 text-sm outline-none focus:border-[#7c9a4d] focus:bg-white"
              />
            </div>

            <CustomSelect
              value={statusFilter}
              onChange={setStatusFilter}
              size="md"
              className="min-w-[155px]"
              ariaLabel="Filter organizations by status"
              options={[
                { value: "ALL", label: "All Statuses" },
                { value: "ACTIVE", label: "Active" },
                { value: "TRIAL", label: "Trial" },
                { value: "PAST_DUE", label: "Past Due" },
                { value: "CANCELLED", label: "Cancelled" },
              ]}
            />
          </div>

          {/* Tab Content */}
          {(activeTab === "overview" || activeTab === "organizations") && (
            <div className="space-y-4">
              {filteredOrgs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center text-sm text-[#5a5f58]">
                  No organizations match your search or filter.
                </div>
              ) : (
                filteredOrgs.map((org) => {
                  const expanded = expandedIds.includes(org.id);
                  const badgeClass =
                    STATUS_BADGE[org.subscriptionStatus] ||
                    "bg-stone-100 text-stone-700 border-stone-200";

                  return (
                    <div
                      key={org.id}
                      className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                        <button
                          type="button"
                          onClick={() => toggleExpand(org.id)}
                          className="flex flex-1 items-center gap-3 text-left"
                        >
                          {expanded ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-stone-400" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" />
                          )}
                          {org.logoUrl && (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-white p-1">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={org.logoUrl}
                                alt={org.name}
                                className="h-full w-full object-contain"
                              />
                            </div>
                          )}
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-base font-bold text-[#121312]">
                                {org.name}
                              </h2>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badgeClass}`}
                              >
                                {org.subscriptionStatus}
                              </span>
                              <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-600">
                                {org.planName}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#5a5f58]">
                              {org.billingEmail}
                              {org.phone ? ` • ${org.phone}` : ""}
                              {org.gstin ? ` • GSTIN ${org.gstin}` : ""}
                              {" • "}Joined {formatDateShort(org.createdAt)}
                            </p>
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center gap-4">
                          <div className="flex flex-wrap items-center gap-4 font-mono text-xs font-semibold text-stone-700">
                            <span>
                              {org.hotels.length} / {org.maxHotels} Hotels
                            </span>
                            <span>{org.totalRooms} Rooms</span>
                            <span>{org.totalBookings} Stays</span>
                            <span className="text-[#536c2c]">
                              {formatINR(org.totalRevenue)}
                            </span>
                            <span className="inline-flex items-center gap-1 text-stone-600">
                              <Users className="h-3.5 w-3.5" />
                              {org.totalMembers}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openManageModal(org)}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-[#fafaf8] px-2.5 py-1.5 text-xs font-semibold text-[#121312] transition hover:border-[#cde0ad] hover:bg-[#f2f6ea]"
                            >
                              <Settings2 className="h-3.5 w-3.5 text-[#648237]" />
                              Manage
                            </button>

                            {org.isProtectedSuperAdminOrg ? (
                              <span
                                title="Platform Super Admin organization cannot be deleted"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#cde0ad] bg-[#f2f6ea] px-2.5 py-1.5 text-[11px] font-semibold text-[#536c2c]"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Protected
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openDeleteModal(org)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {expanded && (
                        <div className="border-t border-stone-200 bg-[#fafaf8] px-6 py-4">
                          {org.hotels.length === 0 ? (
                            <p className="text-xs text-[#5a5f58]">
                              No hotels added under this organization yet.
                            </p>
                          ) : (
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                              {org.hotels.map((h) => (
                                <div
                                  key={h.id}
                                  className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white p-3.5"
                                >
                                  {h.logoDataUrl ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={h.logoDataUrl}
                                      alt={h.name}
                                      className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-1"
                                    />
                                  ) : (
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-[#fafaf8] text-[#648237]">
                                      <Building2 className="h-4 w-4" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-bold text-[#121312]">
                                      {h.name}
                                    </p>
                                    <p className="mt-0.5 font-mono text-[11px] text-[#5a5f58]">
                                      {h.occupiedCount}/{h.roomsCount} Rooms •{" "}
                                      {h.bookingsCount} Stays •{" "}
                                      {formatINR(h.revenue)}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === "hotels" && (
            <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="border-b border-stone-200 px-6 py-4">
                <h2 className="text-sm font-bold text-[#121312]">
                  All Hotels Across Platform ({allHotels.length})
                </h2>
              </div>
              {allHotels.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5a5f58]">
                  No hotels match your filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stone-200 bg-[#fafaf8] text-[11px] font-bold uppercase tracking-wider text-[#5a5f58]">
                      <tr>
                        <th className="w-12 px-6 py-3">#</th>
                        <th className="px-4 py-3">Hotel</th>
                        <th className="px-4 py-3">Organization</th>
                        <th className="px-4 py-3">Rooms (Occupied)</th>
                        <th className="px-4 py-3">Stays</th>
                        <th className="px-4 py-3">Logins</th>
                        <th className="px-6 py-3 text-right">Billed Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {allHotels.map((h, idx) => (
                        <tr
                          key={h.id}
                          className="transition hover:bg-[#fafaf8]/80"
                        >
                          <td className="px-6 py-3.5 font-mono text-stone-400">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              {h.logoDataUrl ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={h.logoDataUrl}
                                  alt={h.name}
                                  className="h-9 w-9 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-1"
                                />
                              ) : (
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-[#fafaf8] text-[#648237]">
                                  <Building2 className="h-4 w-4" />
                                </div>
                              )}
                              <span className="font-bold text-[#121312]">
                                {h.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-medium text-[#5a5f58]">
                            {h.orgName}
                          </td>
                          <td className="px-4 py-3.5 font-mono font-semibold text-[#121312]">
                            {h.roomsCount}{" "}
                            <span className="text-[#5a5f58]">
                              ({h.occupiedCount} occ)
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-mono">
                            {h.bookingsCount}
                          </td>
                          <td className="px-4 py-3.5 font-mono">
                            {h.loginsCount}
                          </td>
                          <td className="px-6 py-3.5 text-right font-mono font-bold text-[#121312]">
                            {formatINR(h.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "subscriptions" && (
            <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="border-b border-stone-200 px-6 py-4">
                <h2 className="text-sm font-bold text-[#121312]">
                  Organization Plans &amp; Quotas ({filteredOrgs.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 bg-[#fafaf8] text-[11px] font-bold uppercase tracking-wider text-[#5a5f58]">
                    <tr>
                      <th className="px-6 py-3">Organization</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Hotel Quota</th>
                      <th className="px-4 py-3">Renewal / End</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredOrgs.map((org) => {
                      const badgeClass =
                        STATUS_BADGE[org.subscriptionStatus] ||
                        "bg-stone-100 text-stone-700 border-stone-200";
                      return (
                        <tr
                          key={org.id}
                          className="transition hover:bg-[#fafaf8]/80"
                        >
                          <td className="px-6 py-3.5">
                            <div className="font-bold text-[#121312]">
                              {org.name}
                            </div>
                            <div className="text-[11px] text-[#5a5f58]">
                              {org.billingEmail}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#121312]">
                            {org.planName}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badgeClass}`}
                            >
                              {org.subscriptionStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-mono font-semibold">
                            {org.hotels.length} / {org.maxHotels} Hotels
                          </td>
                          <td className="px-4 py-3.5 text-[#5a5f58]">
                            {org.currentPeriodEnd
                              ? formatDateShort(org.currentPeriodEnd)
                              : "—"}
                          </td>
                          <td className="px-6 py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openManageModal(org)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#121312] hover:bg-stone-50"
                              >
                                <Settings2 className="h-3 w-3 text-[#648237]" />
                                Edit Plan / Quota
                              </button>
                              {!org.isProtectedSuperAdminOrg && (
                                <button
                                  type="button"
                                  onClick={() => openDeleteModal(org)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Delete
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Manage Organization Modal */}
      {editingOrg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => !savingOrg && setEditingOrg(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#121312]">
                  Manage {editingOrg.name}
                </h3>
                <p className="text-xs text-[#5a5f58]">
                  {editingOrg.billingEmail}
                </p>
              </div>
              <button
                type="button"
                disabled={savingOrg}
                onClick={() => setEditingOrg(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={saveOrgChanges} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Subscription Status
                </label>
                <CustomSelect
                  value={editStatus}
                  onChange={(val) =>
                    setEditStatus(val as SuperAdminOrg["subscriptionStatus"])
                  }
                  size="lg"
                  className="w-full"
                  ariaLabel="Subscription Status"
                  options={[
                    { value: "ACTIVE", label: "ACTIVE" },
                    { value: "TRIAL", label: "TRIAL" },
                    { value: "PAST_DUE", label: "PAST_DUE" },
                    { value: "CANCELLED", label: "CANCELLED" },
                  ]}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Max Hotels Quota ({editingOrg.hotels.length} currently used)
                </label>
                <input
                  type="number"
                  required
                  min={Math.max(1, editingOrg.hotels.length)}
                  max={500}
                  value={editMaxHotels}
                  onChange={(e) => setEditMaxHotels(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm font-bold outline-none focus:border-[#7c9a4d]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingOrg}
                  onClick={() => setEditingOrg(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-[#5a5f58] hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOrg}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-60"
                >
                  {savingOrg && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Organization Confirmation Modal */}
      {deletingOrg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => !deletingInFlight && setDeletingOrg(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#121312]">
                    Delete Organization
                  </h3>
                  <p className="text-xs text-[#5a5f58]">
                    Permanent action • Cannot be undone
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deletingInFlight}
                onClick={() => setDeletingOrg(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-[#5a5f58]">
              <p className="text-sm text-[#121312]">
                Are you sure you want to permanently delete{" "}
                <span className="font-bold">{deletingOrg.name}</span> (
                {deletingOrg.billingEmail})?
              </p>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-rose-200/80 bg-rose-50/60 p-3 font-mono text-[11px] font-semibold text-rose-900">
                <span>{deletingOrg.hotels.length} Hotels</span>
                <span>{deletingOrg.totalRooms} Rooms</span>
                <span>{deletingOrg.totalBookings} Bookings &amp; Invoices</span>
                <span>{deletingOrg.totalMembers} Team Logins</span>
              </div>

              <p>
                This deletes the organization along with all hotels, rooms,
                guests, bookings, invoices, payments, and user accounts that
                belong only to this organization.
              </p>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingInFlight}
                onClick={() => setDeletingOrg(null)}
                className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-[#5a5f58] hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingInFlight}
                onClick={confirmDeleteOrg}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingInFlight ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Yes, Delete Permanently
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
