"use client";

import { useMemo } from "react";
import {
  Activity,
  Award,
  BarChart3,
  Building2,
  PieChart,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { formatINR } from "@/lib/utils";
import type { ReportData } from "./ReportsClient";

const SOURCE_BAR_COLORS = [
  "#648237",
  "#0284c7",
  "#d97706",
  "#7c3aed",
  "#059669",
  "#64748b",
];

export function ReportsAnalytics({
  data,
  isAdmin,
}: {
  data: ReportData;
  isAdmin: boolean;
}) {
  const analytics = useMemo(() => {
    const logs = data.stayLogs;
    const totalBookings = data.summary.walkInBookings + data.summary.otaBookings;
    const walkInPct =
      totalBookings > 0
        ? Math.round((data.summary.walkInBookings / totalBookings) * 100)
        : 0;
    const otaPct =
      totalBookings > 0
        ? Math.round((data.summary.otaBookings / totalBookings) * 100)
        : 0;

    // Booking source breakdown from stayLogs
    const sourceMap = new Map<string, { count: number; tariff: number }>();
    for (const row of logs) {
      const key = row.bookingSource || "Other";
      const cur = sourceMap.get(key) ?? { count: 0, tariff: 0 };
      cur.count += 1;
      cur.tariff += row.tariff;
      sourceMap.set(key, cur);
    }
    const sourceBreakdown = Array.from(sourceMap.entries())
      .map(([name, val]) => ({
        name,
        count: val.count,
        tariff: val.tariff,
        pct: logs.length > 0 ? Math.round((val.count / logs.length) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count || b.tariff - a.tariff);

    // Extra services & pipeline
    const totalExtras = logs.reduce((s, r) => s + r.extraService, 0);
    const activeStayLogs = logs.filter((r) => r.checkoutBy === null);
    const checkedOutLogs = logs.filter((r) => r.checkoutBy !== null);
    const activePipelineTariff = activeStayLogs.reduce(
      (s, r) => s + r.tariff + r.extraService,
      0
    );

    // Revenue / Tariff comparison max
    const metricCompare = [
      {
        label: "Room Tarif (Booked)",
        amount: data.summary.totalTariff,
        color: "#7c9a4d",
      },
      {
        label: "Total Revenue (Billed)",
        amount: data.summary.revenue,
        color: "#121312",
      },
      {
        label: "Extra Services",
        amount: totalExtras,
        color: "#0284c7",
      },
      {
        label: "GST Collected",
        amount: data.summary.gstCollected,
        color: "#d97706",
      },
    ];
    const maxMetricAmount = Math.max(
      1,
      ...metricCompare.map((m) => m.amount)
    );

    // Hotel performance comparison max
    const maxHotelMoney = Math.max(
      1,
      ...data.hotelBreakdown.flatMap((h) => [h.totalTariff, h.revenue])
    );
    const topRevenueHotel = [...data.hotelBreakdown].sort(
      (a, b) => b.revenue - a.revenue || b.totalTariff - a.totalTariff
    )[0];

    // Top Front Desk performer
    const staffCountMap = new Map<string, number>();
    for (const row of logs) {
      if (row.checkinBy) {
        staffCountMap.set(
          row.checkinBy,
          (staffCountMap.get(row.checkinBy) ?? 0) + 1
        );
      }
      if (row.checkoutBy) {
        staffCountMap.set(
          row.checkoutBy,
          (staffCountMap.get(row.checkoutBy) ?? 0) + 1
        );
      }
    }
    const topStaffEntry = Array.from(staffCountMap.entries()).sort(
      (a, b) => b[1] - a[1]
    )[0];

    // Donut geometry (r = 44, circumference ≈ 276.46)
    const donutRadius = 44;
    const donutCirc = 2 * Math.PI * donutRadius;
    const walkInDash =
      totalBookings > 0
        ? (data.summary.walkInBookings / totalBookings) * donutCirc
        : 0;
    const otaDash =
      totalBookings > 0
        ? (data.summary.otaBookings / totalBookings) * donutCirc
        : 0;

    // Occupancy ring geometry
    const occRadius = 38;
    const occCirc = 2 * Math.PI * occRadius;
    const occDash = (data.summary.occupancyPct / 100) * occCirc;

    return {
      totalBookings,
      walkInPct,
      otaPct,
      sourceBreakdown,
      totalExtras,
      activeCount: activeStayLogs.length,
      checkedOutCount: checkedOutLogs.length,
      activePipelineTariff,
      metricCompare,
      maxMetricAmount,
      maxHotelMoney,
      topRevenueHotel,
      topStaffEntry,
      donutRadius,
      donutCirc,
      walkInDash,
      otaDash,
      occRadius,
      occCirc,
      occDash,
    };
  }, [data]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#648237]" />
          <h2 className="text-base font-bold tracking-tight text-[#121312]">
            Analytics Charts &amp; Insights
          </h2>
        </div>
        <span className="text-xs text-[#5a5f58]">
          Visual performance summary for the selected period &amp; properties
        </span>
      </div>

      {/* Top Row: Channel Mix Donut + Financial & Occupancy Chart */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Channel Mix & Booking Sources */}
        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-[#648237]" />
              <h3 className="text-sm font-bold text-[#121312]">
                Booking Source Mix (Walk-in vs OTA)
              </h3>
            </div>
            <span className="rounded-full bg-[#f2f6ea] px-2.5 py-0.5 text-[11px] font-bold text-[#496027]">
              {data.summary.paidRoomsSold} Stays
            </span>
          </div>

          <div className="mt-5 grid items-center gap-6 sm:grid-cols-[150px_1fr]">
            {/* SVG Donut Chart */}
            <div className="relative mx-auto flex h-36 w-36 items-center justify-center">
              <svg
                viewBox="0 0 120 120"
                className="h-full w-full -rotate-90"
                aria-label="Walk-in versus OTA donut chart"
              >
                <circle
                  cx="60"
                  cy="60"
                  r={analytics.donutRadius}
                  fill="none"
                  stroke="#f1f0eb"
                  strokeWidth="14"
                />
                {analytics.totalBookings > 0 && (
                  <>
                    <circle
                      cx="60"
                      cy="60"
                      r={analytics.donutRadius}
                      fill="none"
                      stroke="#648237"
                      strokeWidth="14"
                      strokeDasharray={`${analytics.walkInDash} ${analytics.donutCirc}`}
                      strokeDashoffset={0}
                      className="transition-all duration-500"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r={analytics.donutRadius}
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth="14"
                      strokeDasharray={`${analytics.otaDash} ${analytics.donutCirc}`}
                      strokeDashoffset={-analytics.walkInDash}
                      className="transition-all duration-500"
                    />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xl font-bold text-[#121312]">
                  {analytics.totalBookings}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                  Bookings
                </span>
              </div>
            </div>

            {/* Channel Legend + Source Bars */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[#d8e3c7] bg-[#f7faf2] px-3 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#496027]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#648237]" />
                    Walk-in
                  </div>
                  <p className="mt-0.5 font-mono text-base font-bold text-[#121312]">
                    {data.summary.walkInBookings}{" "}
                    <span className="text-xs font-semibold text-stone-500">
                      ({analytics.walkInPct}%)
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-800">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#0284c7]" />
                    OTA
                  </div>
                  <p className="mt-0.5 font-mono text-base font-bold text-[#121312]">
                    {data.summary.otaBookings}{" "}
                    <span className="text-xs font-semibold text-stone-500">
                      ({analytics.otaPct}%)
                    </span>
                  </p>
                </div>
              </div>

              {analytics.sourceBreakdown.length > 0 ? (
                <div className="space-y-2 pt-1">
                  {analytics.sourceBreakdown.slice(0, 5).map((src, idx) => (
                    <div key={src.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-stone-700">
                          {src.name}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#121312]">
                          {src.count} ({src.pct}%) • {formatINR(src.tariff)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(4, src.pct)}%`,
                            backgroundColor:
                              SOURCE_BAR_COLORS[idx % SOURCE_BAR_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-stone-400">
                  No stay source records in this period yet.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Financial & Occupancy Breakdown */}
        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#648237]" />
              <h3 className="text-sm font-bold text-[#121312]">
                Tarif, Revenue &amp; Room Utilization
              </h3>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#536c2c]">
              ARR {formatINR(data.summary.arr)}
            </span>
          </div>

          <div className="mt-5 grid items-center gap-6 sm:grid-cols-[135px_1fr]">
            {/* Occupancy Ring Gauge */}
            <div className="flex flex-col items-center">
              <div className="relative flex h-28 w-28 items-center justify-center">
                <svg
                  viewBox="0 0 100 100"
                  className="h-full w-full -rotate-90"
                  aria-label="Room occupancy gauge"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r={analytics.occRadius}
                    fill="none"
                    stroke="#f1f0eb"
                    strokeWidth="10"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={analytics.occRadius}
                    fill="none"
                    stroke="#648237"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${analytics.occDash} ${analytics.occCirc}`}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-lg font-bold text-[#121312]">
                    {data.summary.occupancyPct}%
                  </span>
                  <span className="text-[9px] font-semibold uppercase tracking-wider text-stone-400">
                    Occupancy
                  </span>
                </div>
              </div>
              <p className="mt-1 text-center text-[11px] font-medium text-stone-500">
                <span className="font-mono font-bold text-[#121312]">
                  {data.summary.occupiedRooms}
                </span>{" "}
                active /{" "}
                <span className="font-mono font-bold text-[#121312]">
                  {data.summary.totalRooms}
                </span>{" "}
                rooms
              </p>
            </div>

            {/* Horizontal Bar Chart of Tarif / Revenue / Extras / GST */}
            <div className="space-y-3">
              {analytics.metricCompare.map((m) => {
                const widthPct = Math.round(
                  (m.amount / analytics.maxMetricAmount) * 100
                );
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-stone-700">
                        {m.label}
                      </span>
                      <span className="font-mono font-bold text-[#121312]">
                        {formatINR(m.amount)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${m.amount > 0 ? Math.max(4, widthPct) : 0}%`,
                          backgroundColor: m.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Property Comparison Chart + Operational Insights */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Property Performance Visual Bars */}
        {isAdmin && data.hotelBreakdown.length > 0 && (
          <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#648237]" />
                <h3 className="text-sm font-bold text-[#121312]">
                  Property Tarif vs Billed Revenue
                </h3>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold text-stone-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-[#7c9a4d]" />
                  Tarif
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-[#121312]" />
                  Revenue
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {data.hotelBreakdown.map((h) => {
                const tariffW = Math.round(
                  (h.totalTariff / analytics.maxHotelMoney) * 100
                );
                const revW = Math.round(
                  (h.revenue / analytics.maxHotelMoney) * 100
                );
                return (
                  <div
                    key={h.id}
                    className="rounded-xl border border-stone-100 bg-[#fafaf8] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#121312]">
                          {h.name}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {h.occupiedRooms}/{h.totalRooms} active ({h.occupancyPct}
                          % occ) • {h.paidRoomsSold} paid rooms sold
                        </p>
                      </div>
                      <div className="text-right font-mono text-[11px]">
                        <div className="font-bold text-[#121312]">
                          Rev: {formatINR(h.revenue)}
                        </div>
                        <div className="text-[#536c2c]">
                          Tarif: {formatINR(h.totalTariff)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 space-y-1.5">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200/70">
                        <div
                          className="h-full rounded-full bg-[#7c9a4d] transition-all duration-500"
                          style={{
                            width: `${
                              h.totalTariff > 0 ? Math.max(3, tariffW) : 0
                            }%`,
                          }}
                        />
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200/70">
                        <div
                          className="h-full rounded-full bg-[#121312] transition-all duration-500"
                          style={{
                            width: `${h.revenue > 0 ? Math.max(3, revW) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Executive Insights */}
        <div
          className={`rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs ${
            !isAdmin || data.hotelBreakdown.length === 0 ? "lg:col-span-2" : ""
          }`}
        >
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#648237]" />
              <h3 className="text-sm font-bold text-[#121312]">
                Key Operational Insights
              </h3>
            </div>
            <span className="text-[11px] font-medium text-stone-400">
              Live summary
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#d8e3c7] bg-[#f7faf2] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#496027]">
                <TrendingUp className="h-3.5 w-3.5" />
                Channel Advantage
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#121312]">
                {analytics.totalBookings === 0 ? (
                  "No bookings recorded in the selected date window yet."
                ) : analytics.walkInPct >= analytics.otaPct ? (
                  <>
                    Direct <strong>Walk-in</strong> leads at{" "}
                    <strong>{analytics.walkInPct}%</strong> (
                    {data.summary.walkInBookings}/{analytics.totalBookings}{" "}
                    stays), saving OTA commissions.
                  </>
                ) : (
                  <>
                    <strong>OTA channels</strong> drive{" "}
                    <strong>{analytics.otaPct}%</strong> (
                    {data.summary.otaBookings}/{analytics.totalBookings} stays)
                    vs {analytics.walkInPct}% Walk-in.
                  </>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                <Activity className="h-3.5 w-3.5" />
                In-House Billing Pipeline
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#121312]">
                <strong>{analytics.activeCount}</strong> active stay
                {analytics.activeCount === 1 ? "" : "s"} currently checked in (
                <strong className="font-mono">
                  {formatINR(analytics.activePipelineTariff)}
                </strong>{" "}
                accrued excl. GST) awaiting check-out settlement vs{" "}
                <strong>{analytics.checkedOutCount}</strong> settled stays.
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-[#fafaf8] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-600">
                <Award className="h-3.5 w-3.5 text-[#648237]" />
                Top Property
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#121312]">
                {analytics.topRevenueHotel ? (
                  <>
                    <strong>{analytics.topRevenueHotel.name}</strong> leads with{" "}
                    <strong className="font-mono">
                      {formatINR(analytics.topRevenueHotel.revenue)}
                    </strong>{" "}
                    billed revenue and{" "}
                    <strong className="font-mono">
                      {formatINR(analytics.topRevenueHotel.totalTariff)}
                    </strong>{" "}
                    tariff ({analytics.topRevenueHotel.paidRoomsSold} rooms
                    sold).
                  </>
                ) : (
                  "No property data available yet."
                )}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-[#fafaf8] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-600">
                <Users className="h-3.5 w-3.5 text-[#648237]" />
                Front Desk &amp; Upsells
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#121312]">
                Extra services added{" "}
                <strong className="font-mono">
                  {formatINR(analytics.totalExtras)}
                </strong>{" "}
                across stays.
                {analytics.topStaffEntry && (
                  <>
                    {" "}
                    Most active staff:{" "}
                    <strong>{analytics.topStaffEntry[0]}</strong> (
                    {analytics.topStaffEntry[1]} actions).
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
