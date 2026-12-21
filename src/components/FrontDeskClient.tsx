"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowRight,
  BedDouble,
  Building2,
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  calculateNights,
  formatDateShort,
  formatDateTime,
  formatINR,
} from "@/lib/utils";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { CustomSelect } from "@/components/CustomSelect";

type ExtraChargeItem = {
  id: string;
  description: string;
  category: string;
  amount: number;
};

type ActiveBooking = {
  id: string;
  bookingCode: string;
  status: string;
  checkInExpected: string;
  checkOutExpected: string;
  checkedInAt: string | null;
  nightlyRate: number;
  advancePaid: number;
  adults: number;
  children: number;
  guest: {
    fullName: string;
    phone: string;
    idProofType: string | null;
    idProofNumber: string | null;
    signatureDataUrl?: string | null;
  };
  extraCharges: ExtraChargeItem[];
};

type RoomItem = {
  id: string;
  roomNumber: string;
  floor: string;
  roomType: string;
  basePrice: number;
  status: "AVAILABLE" | "OCCUPIED" | "CLEANING" | "MAINTENANCE";
  activeBooking: ActiveBooking | null;
};

type InvoiceItem = {
  id: string;
  invoiceNumber: string;
  roomSubtotal: number;
  extrasSubtotal: number;
  discount: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  paymentMode: string;
  issuedAt: string;
  guestName: string;
  guestPhone: string;
  roomNumber: string;
};

type HotelItem = {
  id: string;
  name: string;
  code: string;
  city: string;
  gstRate: number;
  rooms: RoomItem[];
  pendingCount: number;
  reservedBookings: (ActiveBooking & {
    room: { id: string; roomNumber: string; roomType: string };
  })[];
  invoices: InvoiceItem[];
};

export function FrontDeskClient({
  hotels,
  isAdmin,
  initialHotelId,
  unassignedNotice = false,
}: {
  hotels: HotelItem[];
  isAdmin: boolean;
  initialHotelId?: string;
  unassignedNotice?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const syncStatus = useRealtimeSync(
    () => router.refresh(),
    !unassignedNotice && hotels.length > 0
  );
  const [selectedHotelId, setSelectedHotelId] = useState(
    initialHotelId || hotels[0]?.id || ""
  );
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "AVAILABLE" | "OCCUPIED" | "CLEANING"
  >("ALL");
  const [billingSearch, setBillingSearch] = useState("");
  const [activeStayRoom, setActiveStayRoom] = useState<RoomItem | null>(null);
  const [invoiceReceipt, setInvoiceReceipt] = useState<{
    invoiceNumber: string;
    guestName?: string;
    roomNumber?: string;
    roomSubtotal: number;
    extrasSubtotal: number;
    discount: number;
    cgstAmount: number;
    sgstAmount: number;
    totalAmount: number;
    paymentMode: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [chargeForm, setChargeForm] = useState({
    description: "",
    category: "FOOD" as
      | "FOOD"
      | "LAUNDRY"
      | "EXTRA_BED"
      | "LATE_CHECKOUT"
      | "OTHER",
    amount: "",
  });
  const [editingChargeId, setEditingChargeId] = useState<string | null>(null);
  const [editChargeForm, setEditChargeForm] = useState({
    description: "",
    category: "FOOD" as
      | "FOOD"
      | "LAUNDRY"
      | "EXTRA_BED"
      | "LATE_CHECKOUT"
      | "OTHER",
    amount: "",
  });
  const [checkoutForm, setCheckoutForm] = useState({
    discount: 0,
    gstRate: "12",
    paymentMode: "UPI" as "UPI" | "CASH" | "CARD" | "CORPORATE" | "RAZORPAY",
  });
  const [shiftingRoom, setShiftingRoom] = useState<RoomItem | null>(null);
  const [shiftForm, setShiftForm] = useState({
    targetRoomNumber: "",
    nightlyRate: "",
  });

  const paramTab = searchParams.get("tab");
  const activeTab: "board" | "checkouts" | "billing" =
    paramTab === "checkouts"
      ? "checkouts"
      : paramTab === "billing"
        ? "billing"
        : "board";

  const hotel = useMemo(
    () =>
      isAdmin
        ? hotels.find((h) => h.id === selectedHotelId) || hotels[0]
        : hotels[0],
    [hotels, isAdmin, selectedHotelId]
  );

  const availableRooms = useMemo(
    () => hotel?.rooms.filter((r) => r.status === "AVAILABLE") || [],
    [hotel]
  );

  const occupiedRooms = useMemo(
    () =>
      hotel?.rooms.filter((r) => r.status === "OCCUPIED" && r.activeBooking) ||
      [],
    [hotel]
  );

  const filteredRooms = useMemo(() => {
    if (!hotel) return [];
    if (statusFilter === "ALL") return hotel.rooms;
    return hotel.rooms.filter((r) => r.status === statusFilter);
  }, [hotel, statusFilter]);

  const filteredInvoices = useMemo(() => {
    if (!hotel) return [];
    const q = billingSearch.trim().toLowerCase();
    if (!q) return hotel.invoices;
    return hotel.invoices.filter(
      (inv) =>
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.guestName.toLowerCase().includes(q) ||
        inv.guestPhone.includes(q) ||
        inv.roomNumber.toLowerCase().includes(q)
    );
  }, [hotel, billingSearch]);

  const activePreview = useMemo(() => {
    if (!hotel || !activeStayRoom?.activeBooking) return null;
    const b = activeStayRoom.activeBooking;
    const nights = calculateNights(
      new Date(b.checkedInAt || b.checkInExpected),
      new Date()
    );
    const roomSubtotal = b.nightlyRate * nights;
    const extrasSubtotal = b.extraCharges.reduce((s, c) => s + c.amount, 0);
    const discount = Math.min(
      Number(checkoutForm.discount) || 0,
      roomSubtotal + extrasSubtotal
    );
    const taxable = Math.max(0, roomSubtotal + extrasSubtotal - discount);
    const effectiveGstRate = Math.min(
      100,
      Math.max(0, Number(checkoutForm.gstRate) || 0)
    );
    const gst = Number(((taxable * effectiveGstRate) / 100).toFixed(2));
    const total = Number((taxable + gst).toFixed(2));
    const balanceDue = Math.max(0, total - b.advancePaid);
    return {
      nights,
      roomSubtotal,
      extrasSubtotal,
      discount,
      effectiveGstRate,
      gst,
      total,
      balanceDue,
    };
  }, [activeStayRoom, checkoutForm.discount, checkoutForm.gstRate, hotel]);

  if (unassignedNotice) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-12 text-center shadow-xs">
        <Building2 className="mx-auto h-10 w-10 text-amber-500" />
        <h2 className="mt-4 text-lg font-bold text-[#121312]">
          No Hotel Assigned to This Login
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#5a5f58]">
          Each Front Desk login is strictly scoped to a single hotel. Please ask
          your Organization Admin to assign a property to your account in Team
          &amp; Logins.
        </p>
      </div>
    );
  }

  if (!hotel) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center">
        <Building2 className="mx-auto h-10 w-10 text-stone-400" />
        <h2 className="mt-4 text-lg font-bold text-[#121312]">
          No Hotels Configured Yet
        </h2>
        <p className="mt-1 text-sm text-[#5a5f58]">
          {isAdmin
            ? "Add your first hotel property in Hotels to start managing check-ins."
            : "Your assigned property is not available yet. Contact your Organization Admin."}
        </p>
        {isAdmin && (
          <Link
            href="/dashboard/hotels"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#648237]"
          >
            Go to Hotels
          </Link>
        )}
      </div>
    );
  }

  const availableCount = availableRooms.length;
  const occupiedCount = occupiedRooms.length;
  const cleaningCount = hotel.rooms.filter(
    (r) => r.status === "CLEANING"
  ).length;
  const totalBilledToday = hotel.invoices.reduce(
    (sum, inv) => sum + inv.totalAmount,
    0
  );

  function setTab(tab: "board" | "checkouts" | "billing") {
    if (tab === "board") {
      router.replace("/dashboard", { scroll: false });
    } else {
      router.replace(`/dashboard?tab=${tab}`, { scroll: false });
    }
  }

  function openCheckInPage(roomId?: string) {
    if (!hotel) return;
    const params = new URLSearchParams();
    if (isAdmin) params.set("hotelId", hotel.id);
    if (roomId) params.set("roomId", roomId);
    const qs = params.toString();
    router.push(qs ? `/dashboard/checkin?${qs}` : "/dashboard/checkin");
  }

  function openActiveStay(room: RoomItem) {
    setError(null);
    setChargeForm({ description: "", category: "FOOD", amount: "" });
    setEditingChargeId(null);
    setCheckoutForm({
      discount: 0,
      gstRate: String(hotel?.gstRate ?? 12),
      paymentMode: "UPI",
    });
    setActiveStayRoom(room);
  }

  function startEditCharge(c: ExtraChargeItem) {
    setError(null);
    setEditingChargeId(c.id);
    setEditChargeForm({
      description: c.description,
      category: c.category as typeof editChargeForm.category,
      amount: String(c.amount),
    });
  }

  async function saveEditedCharge(chargeId: string) {
    if (!activeStayRoom?.activeBooking) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/bookings/${activeStayRoom.activeBooking.id}/charges/${chargeId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: editChargeForm.description,
            category: editChargeForm.category,
            amount: Number(editChargeForm.amount),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update charge");
      setActiveStayRoom({
        ...activeStayRoom,
        activeBooking: {
          ...activeStayRoom.activeBooking,
          extraCharges: activeStayRoom.activeBooking.extraCharges.map((item) =>
            item.id === chargeId
              ? {
                  id: data.charge.id,
                  description: data.charge.description,
                  category: data.charge.category,
                  amount: Number(data.charge.amount),
                }
              : item
          ),
        },
      });
      setEditingChargeId(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update charge");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCharge(chargeId: string) {
    if (!activeStayRoom?.activeBooking) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/bookings/${activeStayRoom.activeBooking.id}/charges/${chargeId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete charge");
      setActiveStayRoom({
        ...activeStayRoom,
        activeBooking: {
          ...activeStayRoom.activeBooking,
          extraCharges: activeStayRoom.activeBooking.extraCharges.filter(
            (item) => item.id !== chargeId
          ),
        },
      });
      if (editingChargeId === chargeId) setEditingChargeId(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete charge");
    } finally {
      setBusy(false);
    }
  }

  async function checkInReserved(bookingId: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/bookings/checkin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not check in reservation");
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function addExtraCharge(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStayRoom?.activeBooking) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/bookings/${activeStayRoom.activeBooking.id}/charges`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: chargeForm.description,
            category: chargeForm.category,
            amount: Number(chargeForm.amount),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add charge");
      setActiveStayRoom({
        ...activeStayRoom,
        activeBooking: {
          ...activeStayRoom.activeBooking,
          extraCharges: [
            ...activeStayRoom.activeBooking.extraCharges,
            {
              id: data.charge.id,
              description: data.charge.description,
              category: data.charge.category,
              amount: Number(data.charge.amount),
            },
          ],
        },
      });
      setChargeForm({ description: "", category: "FOOD", amount: "" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add charge");
    } finally {
      setBusy(false);
    }
  }

  function openShiftRoom(room: RoomItem) {
    if (!room.activeBooking) return;
    setError(null);
    setActiveStayRoom(null);
    setShiftForm({
      targetRoomNumber: "",
      nightlyRate: String(room.activeBooking.nightlyRate),
    });
    setShiftingRoom(room);
  }

  async function submitShiftRoom(e: React.FormEvent) {
    e.preventDefault();
    const cleanRoomNumber = shiftForm.targetRoomNumber.trim();
    const rate = Number(shiftForm.nightlyRate);
    if (!shiftingRoom?.activeBooking || !cleanRoomNumber) {
      setError("Please enter the new room number.");
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setError("Please enter a valid nightly tariff greater than ₹0.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/bookings/${shiftingRoom.activeBooking.id}/shift-room`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetRoomNumber: cleanRoomNumber,
            nightlyRate: rate,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to shift room");
      setShiftingRoom(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to shift room");
    } finally {
      setBusy(false);
    }
  }

  async function completeCheckout() {
    if (!activeStayRoom?.activeBooking) return;
    setBusy(true);
    setError(null);
    try {
      const guestName = activeStayRoom.activeBooking.guest.fullName;
      const roomNumber = activeStayRoom.roomNumber;
      const res = await fetch(
        `/api/bookings/${activeStayRoom.activeBooking.id}/checkout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            discount: Number(checkoutForm.discount) || 0,
            gstRate: Math.min(
              100,
              Math.max(0, Number(checkoutForm.gstRate) || 0)
            ),
            paymentMode: checkoutForm.paymentMode,
            markRoomAvailable: true,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");
      setActiveStayRoom(null);
      setInvoiceReceipt({
        invoiceNumber: data.invoice.invoiceNumber,
        guestName,
        roomNumber,
        roomSubtotal: Number(data.invoice.roomSubtotal),
        extrasSubtotal: Number(data.invoice.extrasSubtotal),
        discount: Number(data.invoice.discount),
        cgstAmount: Number(data.invoice.cgstAmount),
        sgstAmount: Number(data.invoice.sgstAmount),
        totalAmount: Number(data.invoice.totalAmount),
        paymentMode: data.invoice.paymentMode,
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setBusy(false);
    }
  }

  async function markRoomAvailable(roomId: string) {
    setBusy(true);
    try {
      await fetch(`/api/rooms/${roomId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "AVAILABLE" }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header + Property Identity / Admin Switcher + Quick Check-In CTA */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
            Front Desk — {hotel.name}
          </h1>
          <p className="text-sm text-[#5a5f58]">
            Manage walk-in or advance check-ins, stay charges, check-outs, and
            GST invoices for {hotel.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              syncStatus === "live"
                ? "border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c]"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
            title="Real-time sync with check-in tablet, front desk, and admin"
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

          {isAdmin ? (
            <CustomSelect
              value={hotel.id}
              onChange={(nextId) => {
                setSelectedHotelId(nextId);
                setActiveStayRoom(null);
                setInvoiceReceipt(null);
                setBillingSearch("");
                setStatusFilter("ALL");
                setError(null);
              }}
              icon={<Building2 className="h-3.5 w-3.5 text-[#648237]" />}
              size="md"
              className="min-w-[190px]"
              ariaLabel="Switch property desk"
              options={hotels.map((h) => ({ value: h.id, label: h.name }))}
            />
          ) : (
            <div className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 shadow-xs">
              <Building2 className="h-4 w-4 text-[#648237]" />
              <span>
                {hotel.name}
                {hotel.city !== "-" ? ` • ${hotel.city}` : ""}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => openCheckInPage()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#648237]"
          >
            <LogIn className="h-4 w-4" />
            Guest Check-In
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p className="text-xs font-medium text-stone-500">Available Rooms</p>
          <p className="mt-1 text-xl font-bold text-[#648237] sm:text-2xl">
            {availableCount}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p className="text-xs font-medium text-stone-500">
            Active Check-Ins
          </p>
          <p className="mt-1 text-xl font-bold text-[#648237] sm:text-2xl">
            {occupiedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p className="text-xs font-medium text-stone-500">Housekeeping</p>
          <p className="mt-1 text-xl font-bold text-amber-600 sm:text-2xl">
            {cleaningCount}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p className="truncate text-xs font-medium text-stone-500">
            Billed ({hotel.invoices.length} Invoices)
          </p>
          <p className="mt-1 truncate font-mono text-lg font-bold text-[#121312] sm:text-2xl">
            {formatINR(totalBilledToday)}
          </p>
        </div>
      </div>

      {/* 3-Tab Front Desk Navigation */}
      <div className="flex w-full gap-1 overflow-x-auto rounded-xl border border-stone-200 bg-white p-1 shadow-xs sm:inline-flex sm:w-auto">
        <button
          type="button"
          onClick={() => setTab("board")}
          className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-bold transition sm:px-4 ${
            activeTab === "board"
              ? "bg-[#121312] text-white"
              : "text-[#5a5f58] hover:text-[#121312]"
          }`}
        >
          <BedDouble className="h-4 w-4" />
          Room Board ({hotel.rooms.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("checkouts")}
          className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-bold transition sm:px-4 ${
            activeTab === "checkouts"
              ? "bg-[#121312] text-white"
              : "text-[#5a5f58] hover:text-[#121312]"
          }`}
        >
          <LogOut className="h-4 w-4" />
          Active Stays &amp; Check-Out ({occupiedCount})
        </button>
        <button
          type="button"
          onClick={() => setTab("billing")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
            activeTab === "billing"
              ? "bg-[#121312] text-white"
              : "text-[#5a5f58] hover:text-[#121312]"
          }`}
        >
          <Receipt className="h-4 w-4" />
          Billing &amp; Invoices ({hotel.invoices.length})
        </button>
      </div>

      {/* TAB 1: ROOM BOARD */}
      {activeTab === "board" && (
        <>
          {hotel.pendingCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#cde0ad] bg-[#f2f6ea]/60 px-5 py-3.5 shadow-xs">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#7c9a4d] text-white">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#121312]">
                    {hotel.pendingCount} Guest Check-In
                    {hotel.pendingCount > 1 ? "s" : ""} Awaiting Room
                    Assignment
                  </p>
                  <p className="text-xs text-[#5a5f58]">
                    Submitted from the guest check-in tablet — assign rooms and
                    enter office details.
                  </p>
                </div>
              </div>
              <Link
                href={
                  isAdmin
                    ? `/dashboard/pending-checkins?hotelId=${hotel.id}`
                    : "/dashboard/pending-checkins"
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#648237]"
              >
                Review Pending Check-Ins
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#121312]">
                Live Room Board ({filteredRooms.length}
                {statusFilter !== "ALL" ? ` of ${hotel.rooms.length}` : ""}{" "}
                Rooms)
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                {(
                  [
                    { key: "ALL", label: "All", dot: "bg-stone-400" },
                    {
                      key: "AVAILABLE",
                      label: `Available (${availableCount})`,
                      dot: "bg-[#7c9a4d]",
                    },
                    {
                      key: "OCCUPIED",
                      label: `Occupied (${occupiedCount})`,
                      dot: "bg-[#121312]",
                    },
                    {
                      key: "CLEANING",
                      label: `Cleaning (${cleaningCount})`,
                      dot: "bg-amber-500",
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setStatusFilter(item.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 transition ${
                      statusFilter === item.key
                        ? "border-[#121312] bg-[#121312] text-white"
                        : "border-stone-200 bg-[#fafaf8] text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRooms.length === 0 ? (
              hotel.rooms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-stone-200 bg-[#fafaf8] px-4 py-8 text-center">
                  <p className="text-xs font-semibold text-[#121312]">
                    No rooms occupied or recorded yet in {hotel.name}
                  </p>
                  <p className="mt-1 text-xs text-[#5a5f58]">
                    Rooms appear here automatically once Front Desk enters a
                    room number &amp; tariff for a guest check-in.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <Link
                      href={
                        isAdmin
                          ? `/dashboard/pending-checkins?hotelId=${hotel.id}`
                          : "/dashboard/pending-checkins"
                      }
                      className="rounded-lg bg-[#7c9a4d] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#648237]"
                    >
                      Open Pending Check-Ins
                    </Link>
                    <Link
                      href={
                        isAdmin
                          ? `/dashboard/checkin?hotelId=${hotel.id}`
                          : "/dashboard/checkin"
                      }
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#121312] hover:bg-stone-50"
                    >
                      New Check-In
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-stone-500">
                  No rooms match the selected status filter.
                </p>
              )
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {filteredRooms.map((room) => {
                  const isAvailable = room.status === "AVAILABLE";
                  const isOccupied = room.status === "OCCUPIED";
                  const isCleaning = room.status === "CLEANING";

                  return (
                    <div
                      key={room.id}
                      onClick={() => {
                        if (isAvailable) openCheckInPage(room.id);
                        else if (isOccupied) openActiveStay(room);
                      }}
                      className={`group relative cursor-pointer rounded-xl border p-4 transition ${
                        isAvailable
                          ? "border-[#cde0ad] bg-[#f2f6ea]/55 hover:border-[#7c9a4d] hover:bg-[#f2f6ea]"
                          : isOccupied
                            ? "border-stone-300 bg-stone-100/75 hover:border-stone-500 hover:bg-stone-100"
                            : "border-amber-200 bg-amber-50/40"
                      }`}
                    >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-mono text-lg font-bold text-[#121312]">
                          #{room.roomNumber}
                        </span>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                          {room.roomType} • Fl {room.floor}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          isAvailable
                            ? "bg-[#e5efd4] text-[#3f5320]"
                            : isOccupied
                              ? "bg-[#121312] text-white"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {room.status}
                      </span>
                    </div>

                    {isOccupied && room.activeBooking ? (
                      <div className="mt-3 border-t border-stone-200 pt-2.5">
                        <p className="truncate text-xs font-bold text-[#121312]">
                          {room.activeBooking.guest.fullName}
                        </p>
                        <p className="text-[11px] text-[#5a5f58]">
                          Out:{" "}
                          {formatDateShort(room.activeBooking.checkOutExpected)}
                        </p>
                      </div>
                    ) : isCleaning ? (
                      <div className="mt-3 flex items-center justify-between border-t border-amber-200/60 pt-2.5">
                        <span className="text-[11px] text-amber-800">
                          Needs housekeeping
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            markRoomAvailable(room.id);
                          }}
                          className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                        >
                          Mark Ready
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center justify-between border-t border-[#cde0ad]/60 pt-2.5">
                        <span className="font-mono text-xs font-bold text-stone-700">
                          {formatINR(room.basePrice)}/night
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#536c2c]">
                          <LogIn className="h-3 w-3" /> Check In
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            )}
          </div>

          {hotel.reservedBookings.length > 0 && (
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-base font-bold text-[#121312]">
                Upcoming Advance Reservations
              </h2>
              <div className="divide-y divide-stone-100">
                {hotel.reservedBookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#121312]">
                        {b.guest.fullName}{" "}
                        <span className="font-mono text-xs font-normal text-stone-500">
                          ({b.bookingCode})
                        </span>
                      </p>
                      <p className="text-xs text-[#5a5f58]">
                        Room #{b.room.roomNumber} ({b.room.roomType}) •
                        Expected: {formatDateShort(b.checkInExpected)} →{" "}
                        {formatDateShort(b.checkOutExpected)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => checkInReserved(b.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#7c9a4d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#648237]"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Check In Now
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: ACTIVE STAYS & CHECK-OUT QUEUE */}
      {activeTab === "checkouts" && (
        <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="border-b border-stone-200 px-5 py-4">
            <h2 className="text-sm font-bold text-[#121312]">
              Currently Checked-In Guests ({occupiedRooms.length})
            </h2>
          </div>
          {occupiedRooms.length === 0 ? (
            <p className="p-10 text-center text-xs text-stone-500">
              No active stays right now. Use &ldquo;New Check-In&rdquo; or click
              an available room on the Room Board.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fafaf8] text-[11px] font-semibold uppercase text-stone-500">
                  <tr>
                    <th className="px-5 py-3">Room</th>
                    <th className="px-4 py-3">Guest</th>
                    <th className="px-4 py-3">Checked In</th>
                    <th className="px-4 py-3">Nights</th>
                    <th className="px-4 py-3">Extras</th>
                    <th className="px-4 py-3 text-right">Est. Total (+GST)</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {occupiedRooms.map((room) => {
                    const b = room.activeBooking!;
                    const nights = calculateNights(
                      new Date(b.checkedInAt || b.checkInExpected),
                      new Date()
                    );
                    const extras = b.extraCharges.reduce(
                      (s, c) => s + c.amount,
                      0
                    );
                    const sub = b.nightlyRate * nights + extras;
                    const estTotal = sub + (sub * hotel.gstRate) / 100;
                    return (
                      <tr key={room.id} className="hover:bg-[#fafaf8]/80">
                        <td className="px-5 py-3.5 font-mono font-bold text-[#121312]">
                          #{room.roomNumber}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#121312]">
                            {b.guest.fullName}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {b.guest.phone}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-[#5a5f58]">
                          {formatDateShort(b.checkedInAt || b.checkInExpected)}
                        </td>
                        <td className="px-4 py-3.5 font-mono">{nights}</td>
                        <td className="px-4 py-3.5 font-mono">
                          {formatINR(extras)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-[#121312]">
                          {formatINR(estTotal)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openActiveStay(room)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#cde0ad] bg-[#f2f6ea] px-3 py-1.5 text-xs font-semibold text-[#536c2c] transition hover:bg-[#e5efd4]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add Charges
                            </button>
                            <button
                              type="button"
                              onClick={() => openShiftRoom(room)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-[#fafaf8]"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" />
                              Shift Room
                            </button>
                            <button
                              type="button"
                              onClick={() => openActiveStay(room)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#648237] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#536c2c]"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              Check-Out
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BILLING & INVOICES */}
      {activeTab === "billing" && (
        <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
            <h2 className="text-sm font-bold text-[#121312]">
              Generated GST Bills &amp; Invoices ({filteredInvoices.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="absolute top-2.5 left-3 h-3.5 w-3.5 text-stone-400" />
              <input
                value={billingSearch}
                onChange={(e) => setBillingSearch(e.target.value)}
                placeholder="Search invoice, guest, room..."
                className="w-full rounded-lg border border-stone-300 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[#7c9a4d]"
              />
            </div>
          </div>

          {filteredInvoices.length === 0 ? (
            <p className="p-10 text-center text-xs text-stone-500">
              No invoices found. Complete a guest check-out to generate a GST
              invoice.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fafaf8] text-[11px] font-semibold uppercase text-stone-500">
                  <tr>
                    <th className="px-5 py-3">Invoice #</th>
                    <th className="px-4 py-3">Guest</th>
                    <th className="px-4 py-3">Room</th>
                    <th className="px-4 py-3">Room + Extras</th>
                    <th className="px-4 py-3">GST (CGST+SGST)</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Issued</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-5 py-3 text-right">Bill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#fafaf8]/80">
                      <td className="px-5 py-3 font-mono font-semibold text-[#536c2c]">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#121312]">
                          {inv.guestName}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {inv.guestPhone}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono">#{inv.roomNumber}</td>
                      <td className="px-4 py-3 font-mono text-[#5a5f58]">
                        {formatINR(inv.roomSubtotal + inv.extrasSubtotal)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#5a5f58]">
                        {formatINR(inv.cgstAmount + inv.sgstAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                          {inv.paymentMode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-stone-500">
                        {formatDateTime(inv.issuedAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#121312]">
                        {formatINR(inv.totalAmount)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInvoiceReceipt(inv)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
                        >
                          <Receipt className="h-3 w-3" /> View / Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Active Stay & Checkout Modal */}
      {activeStayRoom?.activeBooking && activePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <div className="max-h-[92svh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#121312]">
                  Room #{activeStayRoom.roomNumber} —{" "}
                  {activeStayRoom.activeBooking.guest.fullName}
                </h3>
                <p className="text-xs text-stone-500">
                  {activeStayRoom.activeBooking.bookingCode} •{" "}
                  {activeStayRoom.activeBooking.guest.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveStayRoom(null)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-3 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            {activeStayRoom.activeBooking.guest.signatureDataUrl && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-[#fafaf8] px-4 py-2">
                <span className="text-xs font-semibold text-[#5a5f58]">
                  Guest Signature on File
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeStayRoom.activeBooking.guest.signatureDataUrl}
                  alt="Guest Signature"
                  className="h-10 w-28 rounded-lg border border-stone-200 bg-white object-contain p-1"
                />
              </div>
            )}

            <form
              onSubmit={addExtraCharge}
              className="mt-4 rounded-xl border border-stone-200 bg-[#fafaf8] p-4"
            >
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#5a5f58]">
                Add Extra Charge (Food, Laundry, Bed)
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  required
                  value={chargeForm.description}
                  onChange={(e) =>
                    setChargeForm({
                      ...chargeForm,
                      description: e.target.value,
                    })
                  }
                  placeholder="e.g., Dinner Room Service"
                  className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#7c9a4d]"
                />
                <input
                  type="number"
                  required
                  min={1}
                  value={chargeForm.amount}
                  onChange={(e) =>
                    setChargeForm({ ...chargeForm, amount: e.target.value })
                  }
                  placeholder="₹"
                  className="w-24 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#121312] px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              {activeStayRoom.activeBooking.extraCharges.length > 0 && (
                <ul className="mt-3 space-y-2 border-t border-stone-200 pt-2.5 text-xs">
                  {activeStayRoom.activeBooking.extraCharges.map((c) =>
                    editingChargeId === c.id ? (
                      <li
                        key={c.id}
                        className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#cde0ad] bg-white p-2"
                      >
                        <input
                          value={editChargeForm.description}
                          onChange={(e) =>
                            setEditChargeForm({
                              ...editChargeForm,
                              description: e.target.value,
                            })
                          }
                          placeholder="Description"
                          className="min-w-[120px] flex-1 rounded-md border border-stone-300 px-2 py-1 text-xs outline-none focus:border-[#7c9a4d]"
                        />
                        <input
                          type="number"
                          min={1}
                          value={editChargeForm.amount}
                          onChange={(e) =>
                            setEditChargeForm({
                              ...editChargeForm,
                              amount: e.target.value,
                            })
                          }
                          className="w-20 rounded-md border border-stone-300 px-2 py-1 font-mono text-xs outline-none focus:border-[#7c9a4d]"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => saveEditedCharge(c.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#648237] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#536c2c] disabled:opacity-50"
                          title="Save charge"
                        >
                          <Check className="h-3 w-3" />
                          Save
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setEditingChargeId(null)}
                          className="rounded-md border border-stone-200 p-1 text-stone-500 hover:bg-stone-100"
                          title="Cancel edit"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    ) : (
                      <li
                        key={c.id}
                        className="flex items-center justify-between gap-2 text-stone-700"
                      >
                        <span className="min-w-0 truncate">
                          {c.description}{" "}
                          <span className="text-[10px] text-stone-400">
                            ({c.category})
                          </span>
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="font-mono font-semibold text-[#121312]">
                            {formatINR(c.amount)}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEditCharge(c)}
                            className="rounded-md p-1 text-stone-400 transition hover:bg-[#f2f6ea] hover:text-[#648237]"
                            title="Edit charge"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => deleteCharge(c.id)}
                            className="rounded-md p-1 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600"
                            title="Delete charge"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    )
                  )}
                </ul>
              )}
            </form>

            <div className="mt-4 space-y-2 rounded-xl border border-stone-200 p-4 text-sm">
              <div className="flex justify-between text-[#5a5f58]">
                <span>
                  Room ({activePreview.nights} night
                  {activePreview.nights > 1 ? "s" : ""} ×{" "}
                  {formatINR(activeStayRoom.activeBooking.nightlyRate)})
                </span>
                <span className="font-mono font-semibold text-[#121312]">
                  {formatINR(activePreview.roomSubtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#5a5f58]">
                <span>Extra Charges</span>
                <span className="font-mono font-semibold text-[#121312]">
                  {formatINR(activePreview.extrasSubtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5a5f58]">
                <span>Discount (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={checkoutForm.discount}
                  onChange={(e) =>
                    setCheckoutForm({
                      ...checkoutForm,
                      discount: Number(e.target.value) || 0,
                    })
                  }
                  className="w-24 rounded-lg border border-stone-300 px-2 py-1 text-right font-mono text-xs"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[#5a5f58]">
                <div className="flex flex-wrap items-center gap-2">
                  <span>GST (%)</span>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={checkoutForm.gstRate}
                      onChange={(e) =>
                        setCheckoutForm({
                          ...checkoutForm,
                          gstRate: e.target.value,
                        })
                      }
                      aria-label="GST percentage"
                      className="w-20 rounded-lg border border-stone-300 bg-white px-2 py-1 pr-6 text-right font-mono text-xs font-semibold text-[#121312] outline-none focus:border-[#648237]"
                    />
                    <span className="pointer-events-none absolute right-2 text-[11px] font-semibold text-stone-400">
                      %
                    </span>
                  </div>
                  <span className="text-[11px] text-stone-400">
                    (CGST + SGST)
                  </span>
                </div>
                <span className="font-mono font-semibold text-[#121312]">
                  {formatINR(activePreview.gst)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-bold text-[#121312]">
                <span>Total Invoice Amount</span>
                <span className="font-mono">
                  {formatINR(activePreview.total)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-[#536c2c]">
                <span>Less Advance Paid</span>
                <span className="font-mono">
                  -{formatINR(activeStayRoom.activeBooking.advancePaid)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#536c2c]">
                <span>Balance Due at Checkout</span>
                <span className="font-mono">
                  {formatINR(activePreview.balanceDue)}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-stone-700">
                  Payment Mode:
                </label>
                <CustomSelect
                  value={checkoutForm.paymentMode}
                  onChange={(mode) =>
                    setCheckoutForm({
                      ...checkoutForm,
                      paymentMode: mode as typeof checkoutForm.paymentMode,
                    })
                  }
                  size="sm"
                  className="min-w-[120px]"
                  ariaLabel="Payment Mode"
                  options={[
                    { value: "UPI", label: "UPI" },
                    { value: "CASH", label: "Cash" },
                    { value: "CARD", label: "Card" },
                    { value: "CORPORATE", label: "Corporate" },
                    { value: "RAZORPAY", label: "Razorpay" },
                  ]}
                />
              </div>
              <span className="text-[11px] text-stone-500">
                Room #{activeStayRoom.roomNumber} becomes Available immediately
              </span>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={completeCheckout}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#648237] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#536c2c] disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              Complete Check-Out &amp; Generate GST Invoice
            </button>
          </div>
        </div>
      )}

      {/* Shift Room Modal */}
      {shiftingRoom?.activeBooking && (() => {
        const selectedTarget = availableRooms.find(
          (r) =>
            r.roomNumber.toLowerCase() ===
            shiftForm.targetRoomNumber.trim().toLowerCase()
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
            <div className="max-h-[92svh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-[#121312]">
                    Shift Room — {shiftingRoom.activeBooking.guest.fullName}
                  </h3>
                  <p className="text-xs text-stone-500">
                    Current: Room #{shiftingRoom.roomNumber} •{" "}
                    {shiftingRoom.activeBooking.bookingCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShiftingRoom(null)}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {error && (
                <div className="mt-3 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={submitShiftRoom} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    New Room Number *
                  </label>
                  <input
                    required
                    value={shiftForm.targetRoomNumber}
                    onChange={(e) =>
                      setShiftForm({
                        ...shiftForm,
                        targetRoomNumber: e.target.value,
                      })
                    }
                    placeholder="Enter new room # (e.g., 202)"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 font-mono text-sm font-bold text-[#121312] outline-none focus:border-[#7c9a4d]"
                  />

                  {availableRooms.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[#5a5f58]">
                        Available:
                      </span>
                      {availableRooms.map((r) => {
                        const selected =
                          shiftForm.targetRoomNumber.trim().toLowerCase() ===
                          r.roomNumber.toLowerCase();
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() =>
                              setShiftForm((f) => ({
                                ...f,
                                targetRoomNumber: r.roomNumber,
                              }))
                            }
                            className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                              selected
                                ? "border-[#7c9a4d] bg-[#f2f6ea] text-[#536c2c]"
                                : "border-stone-200 bg-[#fafaf8] text-stone-700 hover:border-stone-300"
                            }`}
                          >
                            #{r.roomNumber} ({formatINR(r.basePrice)})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-stone-700">
                      Nightly Tariff (₹) *
                    </label>
                    {selectedTarget &&
                      selectedTarget.basePrice !==
                        Number(shiftForm.nightlyRate) && (
                        <button
                          type="button"
                          onClick={() =>
                            setShiftForm((f) => ({
                              ...f,
                              nightlyRate: String(selectedTarget.basePrice),
                            }))
                          }
                          className="text-[11px] font-semibold text-[#648237] hover:underline"
                        >
                          Use room rate ({formatINR(selectedTarget.basePrice)})
                        </button>
                      )}
                  </div>
                  <input
                    type="number"
                    required
                    min={1}
                    value={shiftForm.nightlyRate}
                    onChange={(e) =>
                      setShiftForm({
                        ...shiftForm,
                        nightlyRate: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm font-semibold outline-none focus:border-[#7c9a4d]"
                  />
                </div>

                <p className="rounded-xl bg-[#fafaf8] px-3.5 py-2.5 text-xs text-[#5a5f58]">
                  Room #{shiftingRoom.roomNumber} will be marked{" "}
                  <strong className="text-[#536c2c]">Available</strong>{" "}
                  immediately after shifting.
                </p>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShiftingRoom(null)}
                    className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-[#fafaf8]"
                  >
                    Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        busy ||
                        !shiftForm.targetRoomNumber.trim() ||
                        !(Number(shiftForm.nightlyRate) > 0)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#648237] disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      )}
                      Confirm Room Shift
                    </button>
                  </div>
                </form>
            </div>
          </div>
        );
      })()}

      {/* Printable GST Invoice Confirmation Modal */}
      {invoiceReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <div className="max-h-[92svh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#648237]" />
              <h3 className="mt-2 text-lg font-bold text-[#121312]">
                {hotel.name} — Tax Invoice
              </h3>
              <p className="font-mono text-xs text-stone-500">
                Invoice #{invoiceReceipt.invoiceNumber}
                {invoiceReceipt.roomNumber
                  ? ` • Room #${invoiceReceipt.roomNumber}`
                  : ""}
              </p>
              {invoiceReceipt.guestName && (
                <p className="mt-1 text-xs font-semibold text-stone-700">
                  Guest: {invoiceReceipt.guestName}
                </p>
              )}
            </div>
            <div className="mt-5 space-y-2 rounded-xl bg-[#fafaf8] p-4 text-xs">
              <div className="flex justify-between">
                <span>Room Subtotal</span>
                <span className="font-mono">
                  {formatINR(invoiceReceipt.roomSubtotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Extras</span>
                <span className="font-mono">
                  {formatINR(invoiceReceipt.extrasSubtotal)}
                </span>
              </div>
              {invoiceReceipt.discount > 0 && (
                <div className="flex justify-between text-[#536c2c]">
                  <span>Discount</span>
                  <span className="font-mono">
                    -{formatINR(invoiceReceipt.discount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>CGST + SGST</span>
                <span className="font-mono">
                  {formatINR(
                    invoiceReceipt.cgstAmount + invoiceReceipt.sgstAmount
                  )}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2 text-sm font-bold text-[#121312]">
                <span>Total Paid ({invoiceReceipt.paymentMode})</span>
                <span className="font-mono text-[#536c2c]">
                  {formatINR(invoiceReceipt.totalAmount)}
                </span>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-300 py-2.5 text-xs font-bold text-stone-700 hover:bg-[#fafaf8]"
              >
                <Receipt className="h-4 w-4" /> Print Invoice
              </button>
              <button
                type="button"
                onClick={() => setInvoiceReceipt(null)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#7c9a4d] py-2.5 text-xs font-bold text-white hover:bg-[#648237]"
              >
                <Sparkles className="h-4 w-4" /> Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
