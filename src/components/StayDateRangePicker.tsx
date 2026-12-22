"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import { addDaysToYmd, parseYmd, toLocalYmd } from "@/lib/date-ymd";

type PickerField = "checkin" | "checkout";

function formatWeekdayDate(ymd: string): string {
  const dt = parseYmd(ymd);
  if (!dt) return "Select date";
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export function StayDateRangePicker({
  checkInExpected,
  checkOutExpected,
  nights,
  onChange,
}: {
  checkInExpected: string;
  checkOutExpected: string;
  nights: number;
  onChange: (nextCheckIn: string, nextCheckOut: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeField, setActiveField] = useState<PickerField | null>(null);
  const [hoverYmd, setHoverYmd] = useState<string | null>(null);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const base = parseYmd(checkInExpected) ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);

  useEffect(() => {
    if (!activeField) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setActiveField(null);
        setHoverYmd(null);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveField(null);
        setHoverYmd(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [activeField]);

  function openField(field: PickerField) {
    if (activeField === field) {
      setActiveField(null);
      setHoverYmd(null);
      return;
    }
    const targetDate =
      parseYmd(field === "checkin" ? checkInExpected : checkOutExpected) ??
      new Date();
    setViewMonth(new Date(targetDate.getFullYear(), targetDate.getMonth(), 1));
    setHoverYmd(null);
    setActiveField(field);
  }

  function handleDayClick(clickedYmd: string) {
    if (activeField === "checkin") {
      const preservedNights = Math.max(1, nights);
      const nextCheckOut =
        clickedYmd >= checkOutExpected
          ? addDaysToYmd(clickedYmd, preservedNights)
          : checkOutExpected;
      onChange(clickedYmd, nextCheckOut);
      setActiveField("checkout");
      setHoverYmd(null);
      return;
    }

    if (activeField === "checkout") {
      if (clickedYmd < checkInExpected) return;
      onChange(checkInExpected, clickedYmd);
      setHoverYmd(null);
      setActiveField(null);
    }
  }

  function handleResetToday() {
    const t = toLocalYmd(new Date());
    const tom = addDaysToYmd(t, 1);
    onChange(t, tom);
    const parsed = parseYmd(t) ?? new Date();
    setViewMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    setHoverYmd(null);
  }

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let day = 1; day <= totalDays; day += 1) {
      cells.push(toLocalYmd(new Date(year, month, day)));
    }
    return cells;
  }, [viewMonth]);

  const effectivePreviewEnd =
    activeField === "checkout" && hoverYmd && hoverYmd >= checkInExpected
      ? hoverYmd
      : checkOutExpected;

  const isOpen = activeField !== null;

  return (
    <div ref={containerRef} className="relative">
      <div className="grid gap-3.5 sm:grid-cols-2">
        {/* Check-In Trigger Card */}
        <button
          type="button"
          onClick={() => openField("checkin")}
          aria-expanded={activeField === "checkin"}
          className={`group flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
            activeField === "checkin"
              ? "border-[#648237] bg-white ring-2 ring-[#7c9a4d]/20 shadow-xs"
              : "border-stone-200 bg-[#fafaf8] hover:border-stone-300 hover:bg-white"
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                activeField === "checkin"
                  ? "bg-[#648237] text-white"
                  : "bg-[#f2f6ea] text-[#536c2c]"
              }`}
            >
              <Calendar className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                Check-In Date *
              </span>
              <span className="mt-0.5 block truncate text-sm font-bold text-[#121312]">
                {formatWeekdayDate(checkInExpected)}
              </span>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-stone-400 transition-transform ${
              activeField === "checkin" ? "rotate-180 text-[#648237]" : ""
            }`}
          />
        </button>

        {/* Check-Out Trigger Card */}
        <button
          type="button"
          onClick={() => openField("checkout")}
          aria-expanded={activeField === "checkout"}
          className={`group flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
            activeField === "checkout"
              ? "border-[#648237] bg-white ring-2 ring-[#7c9a4d]/20 shadow-xs"
              : "border-stone-200 bg-[#fafaf8] hover:border-stone-300 hover:bg-white"
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                activeField === "checkout"
                  ? "bg-[#648237] text-white"
                  : "bg-[#f2f6ea] text-[#536c2c]"
              }`}
            >
              <CalendarDays className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                Check-Out Date *
              </span>
              <span className="mt-0.5 block truncate text-sm font-bold text-[#121312]">
                {formatWeekdayDate(checkOutExpected)}
              </span>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-stone-400 transition-transform ${
              activeField === "checkout" ? "rotate-180 text-[#648237]" : ""
            }`}
          />
        </button>
      </div>

      {/* Compact Hospitality Stay Calendar Popover */}
      {isOpen && (
        <div
          className={`absolute top-full z-40 mt-1.5 w-[min(17.5rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xl shadow-black/15 sm:w-[272px] ${
            activeField === "checkout"
              ? "left-0 sm:left-auto sm:right-0"
              : "left-0"
          }`}
        >
          {/* Dark Meridian Mode Header */}
          <div className="flex items-center justify-between gap-1.5 bg-[#121312] px-2.5 py-2 text-white">
            <div className="flex items-center gap-0.5 rounded-lg bg-white/10 p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => openField("checkin")}
                className={`rounded-md px-2 py-0.5 transition ${
                  activeField === "checkin"
                    ? "bg-[#7c9a4d] text-white shadow-2xs"
                    : "text-stone-300 hover:text-white"
                }`}
              >
                Check-In
              </button>
              <button
                type="button"
                onClick={() => openField("checkout")}
                className={`rounded-md px-2 py-0.5 transition ${
                  activeField === "checkout"
                    ? "bg-[#7c9a4d] text-white shadow-2xs"
                    : "text-stone-300 hover:text-white"
                }`}
              >
                Check-Out
              </button>
            </div>

            <span className="rounded-full bg-[#648237]/30 px-2 py-0.5 font-mono text-[10px] font-bold text-[#b8d882]">
              {nights}N
            </span>
          </div>

          {/* Month Controls */}
          <div className="flex items-center justify-between border-b border-stone-100 px-2.5 py-1.5">
            <button
              type="button"
              onClick={() =>
                setViewMonth(
                  (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                )
              }
              aria-label="Previous month"
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <span className="text-xs font-bold text-[#121312]">
              {viewMonth.toLocaleString("en-IN", {
                month: "long",
                year: "numeric",
              })}
            </span>

            <button
              type="button"
              onClick={() =>
                setViewMonth(
                  (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
                )
              }
              aria-label="Next month"
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-100"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Weekday Labels + Grid */}
          <div className="p-2">
            <div className="mb-0.5 grid grid-cols-7 text-center text-[9.5px] font-bold uppercase tracking-wider text-stone-400">
              {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((dayLabel) => (
                <div key={dayLabel} className="py-0.5">
                  {dayLabel}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-y-0.5">
              {calendarCells.map((cellYmd, idx) => {
                if (!cellYmd) {
                  return <div key={`blank-${idx}`} className="h-7" />;
                }

                const dayNum = Number(cellYmd.slice(8, 10));
                const isCheckIn = cellYmd === checkInExpected;
                const isCheckOut = cellYmd === checkOutExpected;
                const isSelectedEnd = isCheckIn || isCheckOut;
                const isInStayRange =
                  cellYmd > checkInExpected && cellYmd < effectivePreviewEnd;
                const isPreviewEnd =
                  activeField === "checkout" &&
                  hoverYmd &&
                  cellYmd === hoverYmd &&
                  hoverYmd >= checkInExpected;
                const isToday = cellYmd === todayYmd;
                const isDisabled =
                  activeField === "checkout" && cellYmd < checkInExpected;

                return (
                  <button
                    key={cellYmd}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleDayClick(cellYmd)}
                    onMouseEnter={() => {
                      if (!isDisabled) setHoverYmd(cellYmd);
                    }}
                    onMouseLeave={() => setHoverYmd(null)}
                    className={`relative flex h-7 items-center justify-center text-[11px] transition ${
                      isDisabled
                        ? "cursor-not-allowed text-stone-300"
                        : isSelectedEnd
                          ? "rounded-lg bg-[#648237] font-bold text-white shadow-2xs"
                          : isPreviewEnd
                            ? "rounded-lg border border-[#648237] bg-[#e5efd4] font-bold text-[#3f5320]"
                            : isInStayRange
                              ? "bg-[#f2f6ea] font-semibold text-[#496027] hover:bg-[#e5efd4]"
                              : isToday
                                ? "rounded-lg bg-stone-100 font-bold text-[#121312] ring-1 ring-[#7c9a4d]/50 hover:bg-[#f2f6ea]"
                                : "rounded-lg font-medium text-[#121312] hover:bg-stone-100"
                    }`}
                  >
                    <span>{dayNum}</span>
                    {isToday && !isSelectedEnd && (
                      <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#648237]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer Quick Actions */}
          <div className="flex items-center justify-between border-t border-stone-100 bg-[#fafaf8] px-2.5 py-1.5">
            <button
              type="button"
              onClick={handleResetToday}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold text-stone-600 transition hover:bg-stone-200/70 hover:text-[#121312]"
            >
              <RotateCcw className="h-3 w-3 text-[#648237]" />
              Today
            </button>

            <button
              type="button"
              onClick={() => {
                setHoverYmd(null);
                setActiveField(null);
              }}
              className="rounded-lg bg-[#648237] px-2.5 py-1 text-[10.5px] font-bold text-white shadow-2xs transition hover:bg-[#536c2c]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
