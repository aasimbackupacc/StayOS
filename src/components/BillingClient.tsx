"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Eye,
  Loader2,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { formatDateShort, formatDateTime, formatINR } from "@/lib/utils";
import { toLocalYmd } from "@/lib/date-ymd";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { CustomSelect } from "@/components/CustomSelect";
import {
  type TaxInvoiceData,
  TaxInvoiceModal,
} from "@/components/TaxInvoiceModal";

type InvoiceExtraCharge = {
  id: string;
  description: string;
  category: string;
  amount: number;
};

type BillingInvoiceItem = {
  id: string;
  invoiceNumber: string;
  organizationName: string;
  hotelName: string;
  hotelLogoUrl: string | null;
  hotelCity: string | null;
  hotelPhone: string | null;
  hotelGstin: string | null;
  bookingCode: string;
  roomSubtotal: number;
  extrasSubtotal: number;
  discount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  amountPaid: number;
  paymentMode: string;
  issuedAt: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string | null;
  guestCompanyName: string | null;
  guestGstin: string | null;
  guestIdProofType: string | null;
  guestIdProofNumber: string | null;
  guestIdProofFileName: string | null;
  guestIdProofDataUrl: string | null;
  guestSignatureDataUrl: string | null;
  roomNumber: string;
  roomType: string | null;
  nightlyRate: number;
  adults: number;
  children: number;
  advancePaid: number;
  checkInExpected: string;
  checkOutExpected: string;
  extraCharges: InvoiceExtraCharge[];
};

const DATE_PRESETS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "all", label: "All Time" },
] as const;

export function BillingClient({
  hotels,
  isAdmin = false,
  initialHotelId = "",
  organizationName,
  organizationLogo = null,
  unassignedNotice = false,
}: {
  hotels: {
    id: string;
    name: string;
    code: string;
    city: string;
    gstin: string | null;
  }[];
  isAdmin?: boolean;
  initialHotelId?: string;
  organizationName?: string;
  organizationLogo?: string | null;
  unassignedNotice?: boolean;
}) {
  const [selectedHotelId, setSelectedHotelId] = useState(
    isAdmin ? initialHotelId : hotels[0]?.id || ""
  );
  const selectedHotel = useMemo(
    () =>
      selectedHotelId
        ? hotels.find((h) => h.id === selectedHotelId) ?? null
        : isAdmin
          ? null
          : hotels[0] ?? null,
    [hotels, isAdmin, selectedHotelId]
  );

  const [range, setRange] = useState("today");
  const [selectedDate, setSelectedDate] = useState(() => toLocalYmd(new Date()));
  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const dateDropdownRef = useRef<HTMLDivElement | null>(null);

  const [paymentFilter, setPaymentFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [invoices, setInvoices] = useState<BillingInvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedReceipt, setSelectedReceipt] =
    useState<TaxInvoiceData | null>(null);
  const [idPreview, setIdPreview] = useState<{
    guestName: string;
    bookingCode: string;
    idType: string | null;
    idNumber: string | null;
    fileName: string;
    dataUrl: string | null;
  } | null>(null);

  const canLoadInvoices = isAdmin ? hotels.length > 0 : Boolean(selectedHotel);

  const loadInvoices = useCallback(
    async (silent = false) => {
      if (!canLoadInvoices) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setRefreshing(true);
      }
      try {
        const params = new URLSearchParams({
          range,
          tzOffset: String(new Date().getTimezoneOffset()),
        });
        const targetHotelId = isAdmin ? selectedHotelId : selectedHotel?.id;
        if (targetHotelId) {
          params.set("hotelId", targetHotelId);
        }
        if (range === "date" && selectedDate) {
          params.set("date", selectedDate);
        }
        const res = await fetch(`/api/invoices?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const json = await res.json();
          setInvoices(json.invoices || []);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canLoadInvoices, isAdmin, selectedHotelId, selectedHotel, range, selectedDate]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInvoices();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadInvoices]);

  const syncStatus = useRealtimeSync(() => {
    void loadInvoices(true);
  }, canLoadInvoices);

  useEffect(() => {
    if (!dateDropdownOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        dateDropdownRef.current &&
        !dateDropdownRef.current.contains(e.target as Node)
      ) {
        setDateDropdownOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDateDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [dateDropdownOpen]);

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(new Date(year, month, d));
    }
    return cells;
  }, [calendarMonth]);

  const activeDateLabel = useMemo(() => {
    if (range === "date" && selectedDate) {
      return formatDateShort(`${selectedDate}T00:00:00`);
    }
    return DATE_PRESETS.find((p) => p.value === range)?.label ?? "Today";
  }, [range, selectedDate]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (paymentFilter && inv.paymentMode !== paymentFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.bookingCode.toLowerCase().includes(q) ||
        inv.hotelName.toLowerCase().includes(q) ||
        inv.guestName.toLowerCase().includes(q) ||
        inv.guestPhone.toLowerCase().includes(q) ||
        inv.roomNumber.toLowerCase().includes(q)
      );
    });
  }, [invoices, paymentFilter, searchQuery]);

  const stats = useMemo(() => {
    return filteredInvoices.reduce(
      (acc, inv) => {
        acc.count += 1;
        acc.totalBilled += inv.totalAmount;
        acc.totalGst += inv.cgstAmount + inv.sgstAmount;
        acc.totalSubtotal += inv.roomSubtotal + inv.extrasSubtotal;
        return acc;
      },
      { count: 0, totalBilled: 0, totalGst: 0, totalSubtotal: 0 }
    );
  }, [filteredInvoices]);

  if (unassignedNotice) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-10 text-center shadow-xs">
        <Building2 className="mx-auto h-10 w-10 text-amber-500" />
        <h2 className="mt-4 text-lg font-bold text-[#121312]">
          No Hotel Assigned to This Login
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#5a5f58]">
          Each Front Desk login is scoped to a single property. Ask your
          Organization Admin to assign a hotel before viewing invoices.
        </p>
      </div>
    );
  }

  if (isAdmin && hotels.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
        <Building2 className="mx-auto h-10 w-10 text-stone-400" />
        <h2 className="mt-4 text-lg font-bold text-[#121312]">
          No Hotels Configured Yet
        </h2>
        <p className="mt-1 text-sm text-[#5a5f58]">
          Add your first hotel property to manage billing and GST invoices.
        </p>
        <Link
          href="/dashboard/hotels"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#648237] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#536c2c]"
        >
          Go to Manage Hotels
        </Link>
      </div>
    );
  }

  if (!isAdmin && !selectedHotel) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
        <Receipt className="mx-auto h-10 w-10 text-stone-400" />
        <h2 className="mt-4 text-lg font-bold text-[#121312]">
          No Property Found
        </h2>
        <p className="mt-1 text-sm text-[#5a5f58]">
          Your hotel profile is not configured yet.
        </p>
      </div>
    );
  }

  const todayYmd = toLocalYmd(new Date());
  const scopeSubtitle = isAdmin
    ? selectedHotel
      ? selectedHotel.name
      : `All Hotels (${hotels.length})`
    : selectedHotel?.name || "";

  return (
    <div className="space-y-6">
      {/* Header + Calendar & Mode Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          {isAdmin && organizationLogo ? (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-white p-1 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={organizationLogo}
                alt={organizationName || "Organization"}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c] shadow-xs">
              <Receipt className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-[#121312] sm:text-2xl">
              {isAdmin ? (
                <>
                  {organizationName || "Admin Console"}{" "}
                  <span className="font-semibold text-[#648237]">
                    (Billing &amp; Invoices)
                  </span>
                </>
              ) : (
                <>Billing &amp; Invoices — {selectedHotel?.name}</>
              )}
            </h1>
            <p className="mt-0.5 text-sm text-[#5a5f58]">
              Pick any date on the calendar to review generated GST bills and
              print receipts{isAdmin ? ` • ${scopeSubtitle}` : ""}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[11px] font-semibold shadow-2xs ${
              syncStatus === "live"
                ? "border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c]"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
          >
            {refreshing ? (
              <Loader2 className="h-3 w-3 animate-spin text-[#648237]" />
            ) : (
              <span
                className={`h-2 w-2 rounded-full ${
                  syncStatus === "live"
                    ? "animate-pulse bg-[#7c9a4d]"
                    : "bg-amber-500"
                }`}
              />
            )}
            {refreshing
              ? "Updating..."
              : syncStatus === "live"
                ? "Live Sync"
                : "Syncing..."}
          </span>

          {isAdmin && (
            <CustomSelect
              value={selectedHotelId}
              onChange={(nextId) => {
                setSelectedHotelId(nextId);
                setSelectedReceipt(null);
              }}
              icon={<Building2 className="h-3.5 w-3.5 text-[#648237]" />}
              size="md"
              className="min-w-[170px]"
              ariaLabel="Filter billing and invoices by hotel"
              options={[
                { value: "", label: `All Hotels (${hotels.length})` },
                ...hotels.map((h) => ({ value: h.id, label: h.name })),
              ]}
            />
          )}

          {/* Calendar & Date Selector Dropdown */}
          <div ref={dateDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setDateDropdownOpen((o) => !o)}
              className={`inline-flex h-9 items-center gap-2 rounded-xl border bg-white px-3.5 text-xs font-semibold text-[#121312] shadow-2xs transition ${
                dateDropdownOpen || range === "date"
                  ? "border-[#648237] ring-1 ring-[#648237]/20"
                  : "border-stone-300 hover:border-stone-400"
              }`}
            >
              <Calendar className="h-3.5 w-3.5 text-[#648237]" />
              <span>{activeDateLabel}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-stone-500 transition-transform ${
                  dateDropdownOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {dateDropdownOpen && (
              <div className="absolute left-0 top-full z-40 mt-2 w-[min(17.5rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl sm:left-auto sm:right-0 sm:w-[276px]">
                {/* Quick Presets */}
                <div className="grid grid-cols-2 gap-1 border-b border-stone-100 bg-[#fafaf8] p-2">
                  {DATE_PRESETS.map((preset) => {
                    const isActive = range === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => {
                          setRange(preset.value);
                          setDateDropdownOpen(false);
                        }}
                        className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] transition ${
                          isActive
                            ? "bg-[#648237] font-bold text-white shadow-2xs"
                            : "bg-white font-semibold text-stone-700 hover:bg-stone-100"
                        }`}
                      >
                        <span>{preset.label}</span>
                        {isActive && <Check className="h-3 w-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Inline Compact Date Calendar */}
                <div className="p-2.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#496027]">
                      <CalendarDays className="h-3.5 w-3.5 text-[#648237]" />
                      Pick Particular Date
                    </span>
                  </div>

                  <div className="mb-2 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth(
                          (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                        )
                      }
                      aria-label="Previous month"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-xs font-bold text-[#121312]">
                      {calendarMonth.toLocaleString("en-IN", {
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth(
                          (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
                        )
                      }
                      aria-label="Next month"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mb-0.5 grid grid-cols-7 text-center text-[9.5px] font-bold uppercase text-stone-400">
                    {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                      <div key={d} className="py-0.5">
                        {d}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-y-0.5">
                    {calendarDays.map((day, idx) => {
                      if (!day) {
                        return <div key={`empty-${idx}`} className="h-7" />;
                      }
                      const ymd = toLocalYmd(day);
                      const isSelected =
                        range === "date" && selectedDate === ymd;
                      const isToday = ymd === todayYmd;

                      return (
                        <button
                          key={ymd}
                          type="button"
                          onClick={() => {
                            setSelectedDate(ymd);
                            setRange("date");
                            setDateDropdownOpen(false);
                          }}
                          className={`relative flex h-7 items-center justify-center rounded-lg text-[11px] font-semibold transition ${
                            isSelected
                              ? "bg-[#648237] text-white shadow-2xs"
                              : isToday
                                ? "bg-stone-100 text-[#121312] ring-1 ring-[#7c9a4d]/50 hover:bg-[#f2f6ea]"
                                : "text-stone-700 hover:bg-[#f2f6ea] hover:text-[#496027]"
                          }`}
                        >
                          <span>{day.getDate()}</span>
                          {isToday && !isSelected && (
                            <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#648237]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <CustomSelect
            value={paymentFilter}
            onChange={setPaymentFilter}
            icon={<CreditCard className="h-3.5 w-3.5 text-[#648237]" />}
            size="md"
            className="min-w-[140px]"
            ariaLabel="Filter invoices by payment mode"
            options={[
              { value: "", label: "All Modes" },
              { value: "UPI", label: "UPI" },
              { value: "CASH", label: "Cash" },
              { value: "CARD", label: "Card" },
              { value: "CORPORATE", label: "Corporate" },
              { value: "RAZORPAY", label: "Razorpay" },
            ]}
          />
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-stone-500">Invoices</p>
            <Receipt className="h-4 w-4 text-[#648237]" />
          </div>
          <p className="mt-1 font-mono text-xl font-bold text-[#121312] sm:text-2xl">
            {stats.count}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-stone-400">
            {activeDateLabel}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-stone-500">Total Billed</p>
            <Wallet className="h-4 w-4 text-[#648237]" />
          </div>
          <p className="mt-1 truncate font-mono text-lg font-bold text-[#536c2c] sm:text-2xl">
            {formatINR(stats.totalBilled)}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-stone-400">
            Incl. GST &amp; adjustments
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-stone-500">GST Collected</p>
            <CreditCard className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-1 truncate font-mono text-lg font-bold text-[#121312] sm:text-2xl">
            {formatINR(stats.totalGst)}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-stone-400">
            CGST + SGST total
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-stone-500">
              Room + Extras
            </p>
            <Building2 className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1 truncate font-mono text-lg font-bold text-[#121312] sm:text-2xl">
            {formatINR(stats.totalSubtotal)}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-stone-400">
            Pre-tax stay charges
          </p>
        </div>
      </div>

      {/* Bills & Invoices Ledger */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-[#121312]">
              Generated GST Bills &amp; Invoices ({filteredInvoices.length})
            </h2>
            <p className="text-[11px] text-stone-500">
              Showing invoices for <strong>{activeDateLabel}</strong>
              {isAdmin ? ` • ${scopeSubtitle}` : ""}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute top-2.5 left-3 h-3.5 w-3.5 text-stone-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search invoice #, booking, guest, room..."
              className="w-full rounded-xl border border-stone-300 bg-white py-2 pr-3 pl-8 text-xs outline-none transition focus:border-[#648237]"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-xs font-semibold text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#648237]" />
            Loading invoices for {activeDateLabel}...
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-10 text-center">
            <Receipt className="mx-auto h-9 w-9 text-stone-300" />
            <p className="mt-3 text-sm font-bold text-[#121312]">
              No bills or invoices for {activeDateLabel}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Complete a guest check-out or choose another date from the
              calendar above.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {range !== "today" && (
                <button
                  type="button"
                  onClick={() => setRange("today")}
                  className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Jump to Today
                </button>
              )}
              {range !== "all" && (
                <button
                  type="button"
                  onClick={() => setRange("all")}
                  className="rounded-xl bg-[#648237] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#536c2c]"
                >
                  View All Invoices
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-stone-200 bg-[#fafaf8] text-[11px] font-bold uppercase tracking-wider text-stone-500">
                <tr className="divide-x divide-stone-200">
                  <th className="px-4 py-3">Invoice #</th>
                  {isAdmin && <th className="px-4 py-3">Hotel</th>}
                  <th className="px-4 py-3">Ref Code</th>
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-3.5 py-3">Room</th>
                  <th className="px-4 py-3">Room + Extras</th>
                  <th className="px-4 py-3">GST (CGST+SGST)</th>
                  <th className="px-3.5 py-3">Mode</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-center">Verification ID</th>
                  <th className="px-4 py-3 text-right">Bill</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="divide-x divide-stone-100 hover:bg-[#f9faf7]"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-[#536c2c]">
                      {inv.invoiceNumber}
                    </td>
                    {isAdmin && (
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#121312]">
                        {inv.hotelName}
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-stone-600">
                      {inv.bookingCode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#121312]">
                        {inv.guestName}
                      </p>
                      <p className="font-mono text-[11px] text-stone-500">
                        {inv.guestPhone}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 font-mono font-semibold text-[#121312]">
                      #{inv.roomNumber}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[#5a5f58]">
                      {formatINR(inv.roomSubtotal + inv.extrasSubtotal)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[#5a5f58]">
                      {formatINR(inv.cgstAmount + inv.sgstAmount)}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3">
                      <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                        {inv.paymentMode}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-stone-500">
                      {formatDateTime(inv.issuedAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold text-[#121312]">
                      {formatINR(inv.totalAmount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-center">
                      {inv.guestIdProofDataUrl ||
                      inv.guestIdProofType ||
                      inv.guestIdProofNumber ? (
                        <button
                          type="button"
                          onClick={() =>
                            setIdPreview({
                              guestName: inv.guestName,
                              bookingCode: inv.bookingCode,
                              idType: inv.guestIdProofType,
                              idNumber: inv.guestIdProofNumber,
                              fileName:
                                inv.guestIdProofFileName || "ID Document",
                              dataUrl: inv.guestIdProofDataUrl,
                            })
                          }
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                            inv.guestIdProofDataUrl
                              ? "border-[#cde0ad] bg-[#f2f6ea] text-[#496027] hover:bg-[#e5efd4]"
                              : "border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                          }`}
                        >
                          <Eye className="h-3 w-3" />
                          {inv.guestIdProofDataUrl ? "Preview ID" : "View ID"}
                        </button>
                      ) : (
                        <span className="text-[11px] text-stone-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(inv)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition hover:bg-stone-100"
                      >
                        <Printer className="h-3 w-3" />
                        View / Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable Tax Invoice Modal */}
      {selectedReceipt && (
        <TaxInvoiceModal
          invoice={selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
        />
      )}

      {/* Verification ID Preview Lightbox */}
      {idPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setIdPreview(null)}
        >
          <div
            className="max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f2f6ea] text-[#536c2c]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-[#121312]">
                    Verification ID — {idPreview.guestName}
                  </h3>
                  <p className="truncate font-mono text-[11px] text-stone-500">
                    {idPreview.bookingCode} • {idPreview.fileName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIdPreview(null)}
                aria-label="Close verification ID preview"
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 border-b border-stone-100 bg-[#fafaf8] px-4 py-3 text-xs sm:px-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  ID Type
                </p>
                <p className="mt-0.5 font-semibold text-[#121312]">
                  {idPreview.idType?.replace("_", " ") || "Not specified"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Document Number
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#121312]">
                  {idPreview.idNumber || "—"}
                </p>
              </div>
            </div>

            {idPreview.dataUrl ? (
              <div className="bg-[#121312] p-3">
                {idPreview.dataUrl.startsWith("data:image") ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={idPreview.dataUrl}
                    alt={`Verification ID for ${idPreview.guestName}`}
                    className="mx-auto max-h-[60svh] rounded-lg object-contain"
                  />
                ) : (
                  <iframe
                    src={idPreview.dataUrl}
                    title={idPreview.fileName}
                    className="h-[60svh] w-full rounded-lg bg-white"
                  />
                )}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-stone-500">
                No ID photo or PDF scan was uploaded at check-in for this
                guest.
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 border-t border-stone-100 px-4 py-3 sm:px-5">
              {idPreview.dataUrl && (
                <a
                  href={idPreview.dataUrl}
                  download={idPreview.fileName}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Download className="h-3.5 w-3.5 text-[#648237]" />
                  Download ID
                </a>
              )}
              <button
                type="button"
                onClick={() => setIdPreview(null)}
                className="rounded-xl bg-[#121312] px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
