"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Building2,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
  UserCheck,
} from "lucide-react";
import { formatDateShort, formatDateTime } from "@/lib/utils";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { CustomSelect } from "@/components/CustomSelect";

type ActivityLogItem = {
  id: string;
  hotelId: string;
  hotelName: string;
  bookingId: string | null;
  actionType: string;
  actionLabel: string;
  details: string | null;
  roomNumber: string | null;
  guestName: string | null;
  performedByName: string;
  performedByRole: string;
  createdAt: string;
};

const DATE_PRESETS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "all", label: "All Time" },
] as const;

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getActionBadgeStyle(actionType: string): string {
  switch (actionType) {
    case "CHECK_IN":
      return "border-[#cde0ad] bg-[#f2f6ea] text-[#496027]";
    case "CHECK_OUT":
      return "border-sky-200 bg-sky-50 text-sky-800";
    case "ROOM_SHIFT":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "CHARGE_ADDED":
    case "CHARGE_UPDATED":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "CHARGE_DELETED":
      return "border-rose-200 bg-rose-50 text-rose-700";
    case "RESERVATION":
      return "border-violet-200 bg-violet-50 text-violet-800";
    case "ROOM_STATUS":
    case "PENDING_CHECKIN":
    default:
      return "border-stone-200 bg-stone-100 text-stone-700";
  }
}

export function ActiveLogsClient({
  hotels,
  isAdmin,
  organizationName,
  organizationLogo,
}: {
  hotels: { id: string; name: string; code: string }[];
  isAdmin: boolean;
  organizationName: string;
  organizationLogo: string | null;
}) {
  const [hotelId, setHotelId] = useState("");
  const [range, setRange] = useState("today");
  const [selectedDate, setSelectedDate] = useState(() => toYmd(new Date()));
  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [calendarOpenInMenu, setCalendarOpenInMenu] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const dateDropdownRef = useRef<HTMLDivElement | null>(null);

  const [staffFilter, setStaffFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [staffNames, setStaffNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const syncStatus = useRealtimeSync(() => setRefreshTick((t) => t + 1));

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
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [dateDropdownOpen]);

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstDayWeekday; i += 1) cells.push(null);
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

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading((prev) => (logs.length === 0 && prev ? true : false));
      setRefreshing(true);
      const params = new URLSearchParams({ range });
      if (range === "date" && selectedDate) {
        params.set("date", selectedDate);
      }
      if (hotelId) params.set("hotelId", hotelId);

      const res = await fetch(`/api/activity-logs?${params.toString()}`);
      if (res.ok && active) {
        const json = await res.json();
        setLogs(json.logs || []);
        setStaffNames(json.staffNames || []);
      }
      if (active) {
        setLoading(false);
        setRefreshing(false);
      }
    }
    load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotelId, range, selectedDate, refreshTick]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((item) => {
      if (staffFilter && item.performedByName !== staffFilter) return false;
      if (actionFilter && item.actionType !== actionFilter) return false;
      if (q) {
        const haystack = [
          item.hotelName,
          item.actionLabel,
          item.details ?? "",
          item.roomNumber ?? "",
          item.guestName ?? "",
          item.performedByName,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [logs, staffFilter, actionFilter, searchQuery]);

  const hasLocalFilters = Boolean(staffFilter || actionFilter || searchQuery);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          {organizationLogo ? (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-white p-1 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={organizationLogo}
                alt={organizationName}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c] shadow-xs">
              <Activity className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-[#121312] sm:text-2xl">
              {organizationName}{" "}
              <span className="font-semibold text-[#648237]">
                (Active Logs)
              </span>
            </h1>
            <p className="mt-0.5 text-sm text-[#5a5f58]">
              Front desk activity audit across properties with staff &amp; exact
              timestamps.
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
              value={hotelId}
              onChange={setHotelId}
              icon={<Building2 className="h-3.5 w-3.5 text-[#648237]" />}
              size="md"
              className="min-w-[165px]"
              ariaLabel="Filter active logs by hotel"
              options={[
                { value: "", label: `All Hotels (${hotels.length})` },
                ...hotels.map((h) => ({ value: h.id, label: h.name })),
              ]}
            />
          )}

          {/* Date Range + Calendar Selector */}
          <div ref={dateDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setDateDropdownOpen((o) => !o);
                if (range === "date") setCalendarOpenInMenu(true);
              }}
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
              <div className="absolute left-0 top-full z-40 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-stone-200 bg-white p-2 shadow-xl sm:left-auto sm:right-0">
                <div className="space-y-0.5">
                  {DATE_PRESETS.map((preset) => {
                    const isActive = range === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => {
                          setRange(preset.value);
                          setCalendarOpenInMenu(false);
                          setDateDropdownOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                          isActive
                            ? "bg-[#f2f6ea] font-bold text-[#496027]"
                            : "font-medium text-stone-700 hover:bg-stone-50"
                        }`}
                      >
                        <span>{preset.label}</span>
                        {isActive && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })}
                </div>

                <div className="my-2 border-t border-stone-100" />

                <button
                  type="button"
                  onClick={() => setCalendarOpenInMenu((v) => !v)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    calendarOpenInMenu || range === "date"
                      ? "border-[#cde0ad] bg-[#f2f6ea] text-[#496027]"
                      : "border-stone-200 bg-[#fafaf8] text-[#121312] hover:bg-stone-100"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <CalendarDays className="h-3.5 w-3.5 text-[#648237]" />
                    Calendar (Pick Date)
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      calendarOpenInMenu ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {calendarOpenInMenu && (
                  <div className="mt-2 rounded-xl border border-stone-200 bg-[#fafaf8] p-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                          )
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                        aria-label="Previous month"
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
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                        aria-label="Next month"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold uppercase text-stone-400">
                      {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                        <div key={d} className="py-1">
                          {d}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {calendarDays.map((day, idx) => {
                        if (!day) {
                          return <div key={`empty-${idx}`} className="h-7" />;
                        }
                        const ymd = toYmd(day);
                        const isSelected =
                          range === "date" && selectedDate === ymd;
                        const isToday = ymd === toYmd(new Date());
                        return (
                          <button
                            key={ymd}
                            type="button"
                            onClick={() => {
                              setSelectedDate(ymd);
                              setRange("date");
                              setDateDropdownOpen(false);
                            }}
                            className={`inline-flex h-7 w-full items-center justify-center rounded-lg text-[11px] font-semibold transition ${
                              isSelected
                                ? "bg-[#648237] font-bold text-white shadow-2xs"
                                : isToday
                                ? "border border-[#648237] bg-white font-bold text-[#496027]"
                                : "text-stone-700 hover:bg-white hover:shadow-2xs"
                            }`}
                          >
                            {day.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filters & Logs Table Card */}
      <div className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs">
        <div className="flex flex-col justify-between gap-3 border-b border-stone-200 bg-[#fafaf7] px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-[#648237]" />
            <h2 className="text-sm font-bold text-[#121312]">
              Front Desk Activity Logs
            </h2>
            <span className="rounded-full border border-[#d8e3c7] bg-[#f2f6ea] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#536c2c]">
              {filteredLogs.length}
              {filteredLogs.length !== logs.length ? ` / ${logs.length}` : ""}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guest, room, staff..."
                className="h-8 w-full rounded-xl border border-stone-300 bg-white pl-8 pr-3 text-xs font-medium text-[#121312] outline-none focus:border-[#648237] sm:w-52"
              />
            </div>

            <CustomSelect
              value={staffFilter}
              onChange={setStaffFilter}
              size="sm"
              className="w-full sm:w-auto sm:min-w-[165px]"
              ariaLabel="Filter by Front Desk staff"
              options={[
                { value: "", label: "All Front Desk Staff" },
                ...staffNames.map((name) => ({ value: name, label: name })),
              ]}
            />

            <CustomSelect
              value={actionFilter}
              onChange={setActionFilter}
              size="sm"
              className="w-full sm:w-auto sm:min-w-[140px]"
              ariaLabel="Filter by action type"
              options={[
                { value: "", label: "All Actions" },
                { value: "CHECK_IN", label: "Check-In" },
                { value: "CHECK_OUT", label: "Check-Out" },
                { value: "ROOM_SHIFT", label: "Room Shift" },
                { value: "CHARGE_ADDED", label: "Charge Added" },
                { value: "CHARGE_UPDATED", label: "Charge Updated" },
                { value: "CHARGE_DELETED", label: "Charge Removed" },
                { value: "PENDING_CHECKIN", label: "Pending Check-In" },
                { value: "RESERVATION", label: "Reservation" },
                { value: "ROOM_STATUS", label: "Room Status" },
              ]}
            />

            {hasLocalFilters && (
              <button
                type="button"
                onClick={() => {
                  setStaffFilter("");
                  setActionFilter("");
                  setSearchQuery("");
                }}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-600 hover:bg-stone-50"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#648237]" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-stone-200 bg-[#f4f5f0] text-[10.5px] font-bold uppercase tracking-wider text-[#4b5149] [&_th]:border-r [&_th]:border-stone-200/90 [&_th:last-child]:border-r-0">
                <tr>
                  <th className="w-16 whitespace-nowrap px-4 py-3.5 text-center">
                    SRNO
                  </th>
                  <th className="whitespace-nowrap px-4 py-3.5">
                    Date &amp; Time
                  </th>
                  <th className="whitespace-nowrap px-4 py-3.5">Hotel Name</th>
                  <th className="whitespace-nowrap px-4 py-3.5">Action</th>
                  <th className="whitespace-nowrap px-4 py-3.5 text-center">
                    Room No
                  </th>
                  <th className="whitespace-nowrap px-4 py-3.5">Guest</th>
                  <th className="whitespace-nowrap px-4 py-3.5">Details</th>
                  <th className="whitespace-nowrap px-4 py-3.5">
                    Performed By
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/80 [&_td]:border-r [&_td]:border-stone-200/75 [&_td:last-child]:border-r-0">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-12 text-center text-xs text-stone-500"
                    >
                      {logs.length === 0
                        ? "No front desk activity logs recorded in this period yet."
                        : "No matching logs for the selected filters."}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log, idx) => (
                    <tr
                      key={log.id}
                      className="odd:bg-white even:bg-[#fafaf8] transition-colors hover:bg-[#f2f6ea]/55"
                    >
                      <td className="px-4 py-3.5 text-center font-mono text-[11px] font-semibold text-stone-400">
                        {idx + 1}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] tabular-nums text-stone-600">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#121312]">
                        {log.hotelName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getActionBadgeStyle(
                            log.actionType
                          )}`}
                        >
                          {log.actionLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-center">
                        {log.roomNumber ? (
                          <span className="inline-flex items-center rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#121312]">
                            #{log.roomNumber}
                          </span>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-medium text-[#121312]">
                        {log.guestName || (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-stone-600">
                        {log.details || (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d8e3c7] bg-[#f7faf2] px-2.5 py-0.5 text-[11px] font-semibold text-[#496027]">
                          <UserCheck className="h-3 w-3 text-[#648237]" />
                          {log.performedByName}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
