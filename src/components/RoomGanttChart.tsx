"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  LogIn,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { formatDateShort, formatINR } from "@/lib/utils";

export type GanttRoomItem = {
  id: string;
  roomNumber: string;
  floor: string;
  roomType: string;
  basePrice: number;
  status: "AVAILABLE" | "OCCUPIED" | "CLEANING" | "MAINTENANCE";
  activeBooking: {
    id: string;
    bookingCode: string;
    status: string;
    checkInExpected: string;
    checkOutExpected: string;
    checkedInAt: string | null;
    nightlyRate: number;
    guest: {
      fullName: string;
      phone: string;
    };
  } | null;
};

const DAYS_VISIBLE = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfLocalDay(dateInput: Date | string): Date {
  const d = typeof dateInput === "string" ? new Date(dateInput) : new Date(dateInput);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / MS_PER_DAY);
}

function formatDayHeader(date: Date): { weekday: string; dateLabel: string } {
  return {
    weekday: date.toLocaleDateString("en-IN", { weekday: "short" }),
    dateLabel: date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
    }),
  };
}

export function RoomGanttChart({
  rooms,
  onSelectAvailable,
  onSelectOccupied,
  onMarkReady,
}: {
  rooms: GanttRoomItem[];
  onSelectAvailable: (roomId: string) => void;
  onSelectOccupied: (roomId: string) => void;
  onMarkReady: (roomId: string) => void;
}) {
  const [dayOffset, setDayOffset] = useState(0);

  const today = useMemo(() => startOfLocalDay(new Date()), []);
  const windowStart = useMemo(
    () => addDays(today, dayOffset),
    [today, dayOffset]
  );

  const days = useMemo(
    () => Array.from({ length: DAYS_VISIBLE }, (_, idx) => addDays(windowStart, idx)),
    [windowStart]
  );

  const rangeLabel = useMemo(() => {
    const first = days[0];
    const last = days[days.length - 1];
    return `${first.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    })} – ${last.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })}`;
  }, [days]);

  return (
    <div className="space-y-3">
      {/* Timeline Navigation & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#5a5f58]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm border border-[#b5d285] bg-[#e9f2da]" />
            Free / Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm bg-[#121312]" />
            Occupied Stay
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm border border-amber-300 bg-amber-100" />
            Cleaning
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="mr-1 hidden text-xs font-semibold text-[#5a5f58] sm:inline">
            {rangeLabel}
          </span>
          <button
            type="button"
            onClick={() => setDayOffset((d) => d - 7)}
            aria-label="Previous 7 days"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-[#fafaf8] text-stone-700 transition hover:bg-stone-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDayOffset(0)}
            className={`h-8 rounded-lg border px-2.5 text-xs font-semibold transition ${
              dayOffset === 0
                ? "border-[#648237] bg-[#f2f6ea] text-[#496027]"
                : "border-stone-200 bg-[#fafaf8] text-stone-700 hover:bg-stone-100"
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setDayOffset((d) => d + 7)}
            aria-label="Next 7 days"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-[#fafaf8] text-stone-700 transition hover:bg-stone-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Gantt Grid */}
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <div className="min-w-[780px]">
          {/* Date Header Row */}
          <div
            className="grid border-b border-stone-200 bg-[#fafaf8]"
            style={{
              gridTemplateColumns: `165px repeat(${DAYS_VISIBLE}, minmax(88px, 1fr))`,
            }}
          >
            <div className="sticky left-0 z-20 flex items-center border-r border-stone-200 bg-[#fafaf8] px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#5a5f58]">
              Room
            </div>
            {days.map((day) => {
              const { weekday, dateLabel } = formatDayHeader(day);
              const isToday = day.getTime() === today.getTime();
              return (
                <div
                  key={day.toISOString()}
                  className={`flex flex-col items-center justify-center border-r border-stone-200/80 px-2 py-2 text-center last:border-r-0 ${
                    isToday ? "bg-[#f2f6ea]" : ""
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isToday ? "text-[#536c2c]" : "text-stone-400"
                    }`}
                  >
                    {isToday ? "Today" : weekday}
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      isToday ? "text-[#121312]" : "text-stone-700"
                    }`}
                  >
                    {dateLabel}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Room Rows */}
          <div className="divide-y divide-stone-200">
            {rooms.map((room) => {
              const isAvailable = room.status === "AVAILABLE";
              const isOccupied = room.status === "OCCUPIED";
              const isCleaning = room.status === "CLEANING";

              // Compute occupied bar placement inside the 7-day window
              let occupiedStartCol = -1;
              let occupiedSpan = 0;

              if (isOccupied && room.activeBooking) {
                const checkInDay = startOfLocalDay(
                  room.activeBooking.checkedInAt ||
                    room.activeBooking.checkInExpected
                );
                const rawCheckOutDay = startOfLocalDay(
                  room.activeBooking.checkOutExpected
                );
                // Last occupied night is checkOut - 1 day (at least checkInDay)
                const lastNightDay =
                  rawCheckOutDay.getTime() > checkInDay.getTime()
                    ? addDays(rawCheckOutDay, -1)
                    : checkInDay;

                const startDiff = diffDays(checkInDay, windowStart);
                const endDiff = diffDays(lastNightDay, windowStart);

                if (endDiff >= 0 && startDiff < DAYS_VISIBLE) {
                  occupiedStartCol = Math.max(0, startDiff);
                  const clampedEnd = Math.min(DAYS_VISIBLE - 1, endDiff);
                  occupiedSpan = Math.max(1, clampedEnd - occupiedStartCol + 1);
                }
              }

              return (
                <div
                  key={room.id}
                  className="relative grid min-h-[58px] items-stretch"
                  style={{
                    gridTemplateColumns: `165px repeat(${DAYS_VISIBLE}, minmax(88px, 1fr))`,
                  }}
                >
                  {/* Sticky Room Label Column */}
                  <div
                    onClick={() => {
                      if (isAvailable) onSelectAvailable(room.id);
                      else if (isOccupied) onSelectOccupied(room.id);
                    }}
                    className={`sticky left-0 z-10 flex items-center justify-between gap-2 border-r border-stone-200 bg-white px-3.5 py-2 ${
                      isAvailable || isOccupied ? "cursor-pointer hover:bg-[#fafaf8]" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            isAvailable
                              ? "bg-[#7c9a4d]"
                              : isOccupied
                                ? "bg-[#121312]"
                                : "bg-amber-500"
                          }`}
                        />
                        <span className="font-mono text-sm font-bold text-[#121312]">
                          #{room.roomNumber}
                        </span>
                      </div>
                      <p className="truncate text-[10px] font-medium uppercase tracking-wide text-stone-500">
                        {room.roomType} • Fl {room.floor}
                      </p>
                    </div>

                    {isCleaning ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkReady(room.id);
                        }}
                        className="shrink-0 rounded-md bg-amber-600 px-2 py-1 text-[10px] font-bold text-white transition hover:bg-amber-700"
                      >
                        Ready
                      </button>
                    ) : (
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-stone-600">
                        {room.basePrice > 0 ? formatINR(room.basePrice) : "—"}
                      </span>
                    )}
                  </div>

                  {/* Timeline Cells */}
                  <div
                    className="relative col-span-7 grid"
                    style={{
                      gridTemplateColumns: `repeat(${DAYS_VISIBLE}, minmax(88px, 1fr))`,
                    }}
                  >
                    {days.map((day, colIdx) => {
                      const isToday = day.getTime() === today.getTime();
                      const coveredByOccupied =
                        occupiedSpan > 0 &&
                        colIdx >= occupiedStartCol &&
                        colIdx < occupiedStartCol + occupiedSpan;

                      return (
                        <button
                          key={day.toISOString()}
                          type="button"
                          disabled={isCleaning || coveredByOccupied}
                          onClick={() => {
                            if (isAvailable || (isOccupied && !coveredByOccupied)) {
                              onSelectAvailable(room.id);
                            }
                          }}
                          title={
                            isCleaning
                              ? `Room #${room.roomNumber} needs cleaning`
                              : coveredByOccupied
                                ? undefined
                                : `Room #${room.roomNumber} free — click to Check In`
                          }
                          className={`group flex items-center justify-center border-r border-stone-100 px-1.5 py-2 text-[10px] font-semibold transition last:border-r-0 ${
                            isCleaning
                              ? "cursor-default bg-amber-50/60 text-amber-700"
                              : coveredByOccupied
                                ? isToday
                                  ? "bg-[#f2f6ea]/30"
                                  : "bg-white"
                                : isToday
                                  ? "bg-[#f2f6ea]/85 text-[#536c2c] hover:bg-[#e7f0d7]"
                                  : "bg-[#f2f6ea]/35 text-[#648237]/80 hover:bg-[#f2f6ea]"
                          }`}
                        >
                          {isCleaning ? (
                            colIdx === 0 ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                                <Sparkles className="h-3 w-3" />
                                Cleaning
                              </span>
                            ) : null
                          ) : !coveredByOccupied ? (
                            <span className="inline-flex items-center gap-1 opacity-70 transition group-hover:opacity-100">
                              <LogIn className="h-3 w-3" />
                              <span className="hidden sm:inline">Free</span>
                            </span>
                          ) : null}
                        </button>
                      );
                    })}

                    {/* Occupied Gantt Bar Overlay */}
                    {isOccupied && room.activeBooking && occupiedSpan > 0 && (
                      <button
                        type="button"
                        onClick={() => onSelectOccupied(room.id)}
                        title={`${room.activeBooking.guest.fullName} (${room.activeBooking.bookingCode}) • Out: ${formatDateShort(room.activeBooking.checkOutExpected)}`}
                        style={{
                          left: `calc(${(occupiedStartCol / DAYS_VISIBLE) * 100}% + 4px)`,
                          width: `calc(${(occupiedSpan / DAYS_VISIBLE) * 100}% - 8px)`,
                        }}
                        className="absolute top-2 bottom-2 z-10 flex items-center justify-between gap-2 overflow-hidden rounded-lg bg-[#121312] px-2.5 text-left text-white shadow-xs transition hover:bg-stone-800"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#a8c673]" />
                          <span className="truncate text-xs font-bold">
                            {room.activeBooking.guest.fullName}
                          </span>
                        </span>
                        <span className="hidden shrink-0 font-mono text-[10px] text-stone-300 sm:inline">
                          Out {formatDateShort(room.activeBooking.checkOutExpected)}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
