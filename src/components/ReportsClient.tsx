"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Download,
  IndianRupee,
  Loader2,
  LogIn,
  LogOut,
  Percent,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/utils";
import { useRealtimeSync } from "@/lib/use-realtime-sync";

type ReportData = {
  summary: {
    totalRooms: number;
    occupiedRooms: number;
    occupancyPct: number;
    checkIns: number;
    checkOuts: number;
    revenue: number;
    gstCollected: number;
  };
  hotelBreakdown: {
    id: string;
    name: string;
    code: string;
    city: string;
    totalRooms: number;
    occupiedRooms: number;
    occupancyPct: number;
    checkIns: number;
    checkOuts: number;
    revenue: number;
    gstCollected: number;
  }[];
  recentInvoices: {
    id: string;
    invoiceNumber: string;
    hotelName: string;
    hotelCode: string;
    guestName: string;
    guestPhone: string;
    roomNumber: string;
    totalAmount: number;
    gstAmount: number;
    paymentMode: string;
    issuedAt: string;
  }[];
};

export function ReportsClient({
  hotels,
  isAdmin,
  propertyName,
}: {
  hotels: { id: string; name: string; code: string }[];
  isAdmin: boolean;
  propertyName?: string;
}) {
  const [range, setRange] = useState("30d");
  const [hotelId, setHotelId] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const syncStatus = useRealtimeSync(() => setRefreshTick((t) => t + 1));

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading((prev) => (data === null ? true : prev));
      const params = new URLSearchParams({ range });
      if (hotelId) params.set("hotelId", hotelId);
      const res = await fetch(`/api/reports?${params.toString()}`);
      if (res.ok && active) {
        setData(await res.json());
      }
      if (active) setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, hotelId, refreshTick]);

  function exportCsv() {
    if (!data) return;
    const headers = [
      "Invoice No",
      "Hotel",
      "Guest",
      "Phone",
      "Room",
      "Total (INR)",
      "GST (INR)",
      "Payment Mode",
      "Issued At",
    ];
    const rows = data.recentInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.hotelName,
      inv.guestName,
      inv.guestPhone,
      inv.roomNumber,
      inv.totalAmount.toFixed(2),
      inv.gstAmount.toFixed(2),
      inv.paymentMode,
      new Date(inv.issuedAt).toISOString(),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `duocore-stayos-report-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
            {isAdmin
              ? "Admin Panel — Overall Reports"
              : `Property Report — ${propertyName || "Assigned Hotel"}`}
          </h1>
          <p className="text-sm text-[#5a5f58]">
            {isAdmin
              ? "Consolidated multi-hotel performance, occupancy, GST revenue & CSV exports."
              : "Single-property performance, occupancy, GST revenue & CSV exports."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            {syncStatus === "live" ? "Live Sync" : "Syncing..."}
          </span>

          {isAdmin && (
            <select
              value={hotelId}
              onChange={(e) => setHotelId(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 shadow-xs"
            >
              <option value="">All Hotels ({hotels.length})</option>
              {hotels.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.code})
                </option>
              ))}
            </select>
          )}

          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 shadow-xs"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="all">All Time</option>
          </select>

          <button
            type="button"
            onClick={exportCsv}
            disabled={!data?.recentInvoices.length}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#121312] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-stone-800 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {loading || !data ? (
        <div className="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-[#648237]" />
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Total Revenue</span>
                <IndianRupee className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {formatINR(data.summary.revenue)}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Includes {formatINR(data.summary.gstCollected)} GST
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Live Occupancy</span>
                <Percent className="h-4 w-4 text-[#648237]" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {data.summary.occupancyPct}%
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {data.summary.occupiedRooms} / {data.summary.totalRooms} rooms
                occupied
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Check-Ins</span>
                <LogIn className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {data.summary.checkIns}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Selected period arrivals
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Check-Outs</span>
                <LogOut className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#121312]">
                {data.summary.checkOuts}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Completed &amp; billed
              </p>
            </div>
          </div>

          {/* Hotel-wise Breakdown (Admin Only) */}
          {isAdmin && (
            <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="flex items-center gap-2 border-b border-stone-200 px-5 py-4">
                <Building2 className="h-4 w-4 text-[#648237]" />
                <h2 className="text-sm font-bold text-[#121312]">
                  Hotel-Wise Performance Breakdown
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fafaf8] text-[11px] font-semibold uppercase text-stone-500">
                    <tr>
                      <th className="px-5 py-3">Hotel</th>
                      <th className="px-4 py-3">City</th>
                      <th className="px-4 py-3">Occupancy</th>
                      <th className="px-4 py-3">Check-Ins</th>
                      <th className="px-4 py-3">Check-Outs</th>
                      <th className="px-4 py-3 text-right">GST</th>
                      <th className="px-4 py-3 text-right">Revenue</th>
                      <th className="px-5 py-3 text-right">Front Desk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.hotelBreakdown.map((h) => (
                      <tr key={h.id} className="hover:bg-[#fafaf8]/80">
                        <td className="px-5 py-3.5 font-semibold text-[#121312]">
                          {h.name}{" "}
                          <span className="font-mono text-[11px] text-stone-400">
                            ({h.code})
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-[#5a5f58]">{h.city}</td>
                        <td className="px-4 py-3.5">
                          <span className="font-mono font-semibold text-[#648237]">
                            {h.occupancyPct}%
                          </span>{" "}
                          <span className="text-stone-400">
                            ({h.occupiedRooms}/{h.totalRooms})
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono">{h.checkIns}</td>
                        <td className="px-4 py-3.5 font-mono">{h.checkOuts}</td>
                        <td className="px-4 py-3.5 text-right font-mono text-[#5a5f58]">
                          {formatINR(h.gstCollected)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-[#121312]">
                          {formatINR(h.revenue)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            href={`/dashboard?hotelId=${h.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#536c2c] hover:border-[#cde0ad] hover:bg-[#f2f6ea]"
                          >
                            Open Desk <ArrowRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Recent Invoices */}
          <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
            <div className="flex items-center gap-2 border-b border-stone-200 px-5 py-4">
              <BarChart3 className="h-4 w-4 text-[#648237]" />
              <h2 className="text-sm font-bold text-[#121312]">
                Recent Checkout Invoices
              </h2>
            </div>
            {data.recentInvoices.length === 0 ? (
              <p className="p-8 text-center text-xs text-stone-500">
                No checkout invoices recorded in this date range yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fafaf8] text-[11px] font-semibold uppercase text-stone-500">
                    <tr>
                      <th className="px-5 py-3">Invoice</th>
                      <th className="px-4 py-3">Hotel</th>
                      <th className="px-4 py-3">Guest</th>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3">Issued</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.recentInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-[#fafaf8]/80">
                        <td className="px-5 py-3 font-mono font-semibold text-[#536c2c]">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-4 py-3 text-stone-700">
                          {inv.hotelName}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#121312]">
                            {inv.guestName}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            {inv.guestPhone}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          #{inv.roomNumber}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                            {inv.paymentMode}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-stone-500">
                          {formatDateTime(inv.issuedAt)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-bold text-[#121312]">
                          {formatINR(inv.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
