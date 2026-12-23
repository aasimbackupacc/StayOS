"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  Building2,
  ClipboardCheck,
  Clock,
  Eye,
  KeyRound,
  Loader2,
  LogIn,
  PenTool,
  Search,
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

type AvailableRoomItem = {
  id: string;
  roomNumber: string;
  floor: string;
  roomType: string;
  basePrice: number;
};

type PendingBookingItem = {
  id: string;
  bookingCode: string;
  checkInExpected: string;
  checkOutExpected: string;
  adults: number;
  children: number;
  vehicleNumber: string | null;
  createdAt: string;
  guest: {
    fullName: string;
    phone: string;
    email: string | null;
    nationality: string;
    address: string | null;
    idProofType: string | null;
    idProofNumber: string | null;
    idProofFileName: string | null;
    idProofDataUrl: string | null;
    signatureDataUrl: string | null;
  };
};

type PendingHotelItem = {
  id: string;
  name: string;
  code: string;
  city: string;
  gstRate: number;
  availableRooms: AvailableRoomItem[];
  pendingBookings: PendingBookingItem[];
};

export function PendingCheckInsClient({
  hotels,
  isAdmin,
  initialHotelId,
  unassignedNotice = false,
}: {
  hotels: PendingHotelItem[];
  isAdmin: boolean;
  initialHotelId?: string;
  unassignedNotice?: boolean;
}) {
  const router = useRouter();
  const [selectedHotelId, setSelectedHotelId] = useState(
    initialHotelId || hotels[0]?.id || ""
  );
  const [search, setSearch] = useState("");
  const [assigningBooking, setAssigningBooking] =
    useState<PendingBookingItem | null>(null);
  const [idPreview, setIdPreview] = useState<{
    guestName: string;
    fileName: string;
    dataUrl: string;
    isSignature?: boolean;
  } | null>(null);
  const [officeForm, setOfficeForm] = useState({
    roomNumber: "",
    leadSource: "Walk-in Direct",
    checkInTime: "13:30",
    checkOutTime: "11:00",
    nightlyRate: "",
    gstRate: "5",
    advancePaid: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useRealtimeSync(
    () => router.refresh(),
    !unassignedNotice && hotels.length > 0
  );

  const hotel = useMemo(
    () =>
      isAdmin
        ? hotels.find((h) => h.id === selectedHotelId) || hotels[0]
        : hotels[0],
    [hotels, isAdmin, selectedHotelId]
  );

  const filteredPending = useMemo(() => {
    if (!hotel) return [];
    const q = search.trim().toLowerCase();
    if (!q) return hotel.pendingBookings;
    return hotel.pendingBookings.filter(
      (b) =>
        b.guest.fullName.toLowerCase().includes(q) ||
        b.guest.phone.includes(q) ||
        b.bookingCode.toLowerCase().includes(q)
    );
  }, [hotel, search]);

  if (unassignedNotice) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-12 text-center shadow-xs">
        <Building2 className="mx-auto h-10 w-10 text-amber-500" />
        <h2 className="mt-4 text-lg font-bold text-[#121312]">
          No Hotel Assigned to This Login
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#5a5f58]">
          Each Front Desk login is strictly scoped to a single hotel. Please ask
          your Organization Admin to assign a property to your account.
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
            ? "Add a hotel property first in Hotels."
            : "Your assigned property is not available yet. Contact your Organization Admin."}
        </p>
      </div>
    );
  }

  function openAssignModal(pending: PendingBookingItem) {
    setError(null);
    setOfficeForm({
      roomNumber: "",
      leadSource: "Walk-in Direct",
      checkInTime: "13:30",
      checkOutTime: "11:00",
      nightlyRate: "",
      gstRate: "5",
      advancePaid: "",
    });
    setAssigningBooking(pending);
  }

  async function submitOfficeAssignment(e: React.FormEvent) {
    e.preventDefault();
    const cleanRoomNumber = officeForm.roomNumber.trim();
    const rate = Number(officeForm.nightlyRate);
    if (!assigningBooking || !cleanRoomNumber) {
      setError("Please select an available room number.");
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setError("Please enter a valid nightly tariff greater than ₹0.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/checkin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: assigningBooking.id,
          roomNumber: cleanRoomNumber,
          bookingType: "WALK_IN",
          leadSource: officeForm.leadSource,
          checkInTime: officeForm.checkInTime,
          checkOutTime: officeForm.checkOutTime,
          nightlyRate: rate,
          advancePaid: Number(officeForm.advancePaid) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to assign room");
      setAssigningBooking(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign room");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-script text-3xl font-normal tracking-[0.02em] text-[#648237] sm:text-4xl">
            Pending Check-Ins
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin ? (
            <CustomSelect
              value={hotel.id}
              onChange={(nextId) => {
                setSelectedHotelId(nextId);
                setAssigningBooking(null);
                setSearch("");
                setError(null);
              }}
              icon={<Building2 className="h-3.5 w-3.5 text-[#648237]" />}
              size="md"
              className="min-w-[180px]"
              ariaLabel="Select hotel"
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

          <Link
            href={
              isAdmin
                ? `/dashboard/checkin?hotelId=${hotel.id}`
                : "/dashboard/checkin"
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#648237]"
          >
            <LogIn className="h-4 w-4" />
            Guest Check-In Tablet
          </Link>
        </div>
      </div>

      {/* Pending Queue Card */}
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#648237]" />
            <h2 className="text-sm font-bold text-[#121312]">
              Awaiting Room Assignment ({filteredPending.length})
            </h2>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute top-2.5 left-3 h-3.5 w-3.5 text-stone-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search guest, phone, code..."
              className="w-full rounded-lg border border-stone-300 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[#7c9a4d]"
            />
          </div>
        </div>

        {filteredPending.length === 0 ? (
          <div className="p-12 text-center">
            <ClipboardCheck className="mx-auto h-10 w-10 text-stone-300" />
            <p className="mt-3 text-sm font-bold text-stone-800">
              No Pending Check-Ins
            </p>
            <p className="mt-1 text-xs text-stone-500">
              New guest submissions from the check-in tablet will appear here
              automatically in real time.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {filteredPending.map((pb) => {
              const nights = calculateNights(
                new Date(pb.checkInExpected),
                new Date(pb.checkOutExpected)
              );
              const hasIdImage = pb.guest.idProofDataUrl?.startsWith(
                "data:image"
              );

              return (
                <div
                  key={pb.id}
                  className="flex flex-col justify-between gap-4 p-5 transition hover:bg-[#fafaf8]/70 lg:flex-row lg:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-[#121312]">
                        {pb.guest.fullName}
                      </span>
                      <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#5a5f58]">
                        {pb.bookingCode}
                      </span>
                      {pb.guest.signatureDataUrl && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#f2f6ea] px-2 py-0.5 text-[10px] font-bold text-[#536c2c]">
                          <PenTool className="h-2.5 w-2.5" /> Signed
                        </span>
                      )}
                      <span className="text-[11px] text-stone-400">
                        Submitted {formatDateTime(pb.createdAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#5a5f58]">
                      <span>{pb.guest.phone}</span>
                      {pb.guest.email && <span>{pb.guest.email}</span>}
                      <span>
                        {formatDateShort(pb.checkInExpected)} →{" "}
                        {formatDateShort(pb.checkOutExpected)} ({nights}N)
                      </span>
                      <span>
                        {pb.adults} Adult{pb.adults > 1 ? "s" : ""}
                        {pb.children > 0 ? `, ${pb.children} Child` : ""}
                      </span>
                      {pb.vehicleNumber && (
                        <span className="font-mono">{pb.vehicleNumber}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-500">
                      <span>
                        ID:{" "}
                        <strong className="text-stone-700">
                          {pb.guest.idProofType?.replace("_", " ") ||
                            "Not specified"}
                        </strong>
                        {pb.guest.idProofNumber
                          ? ` (${pb.guest.idProofNumber})`
                          : ""}
                      </span>
                      {pb.guest.address && <span>• {pb.guest.address}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {pb.guest.signatureDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setIdPreview({
                            guestName: pb.guest.fullName,
                            fileName: "Guest Signature",
                            dataUrl: pb.guest.signatureDataUrl!,
                            isSignature: true,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-[#fafaf8]"
                      >
                        <PenTool className="h-3.5 w-3.5" />
                        View Signature
                      </button>
                    )}

                    {hasIdImage && pb.guest.idProofDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setIdPreview({
                            guestName: pb.guest.fullName,
                            fileName: pb.guest.idProofFileName || "ID Document",
                            dataUrl: pb.guest.idProofDataUrl!,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-[#fafaf8]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View ID
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openAssignModal(pb)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#648237]"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Assign Room &amp; Office Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Office Details & Room Assignment Modal */}
      {assigningBooking &&
        (() => {
          const stayNights = calculateNights(
            new Date(assigningBooking.checkInExpected),
            new Date(assigningBooking.checkOutExpected)
          );
          const parsedGstRate = Math.max(
            0,
            Math.min(100, Number(officeForm.gstRate) || 0)
          );
          const estRoomTotal =
            stayNights * (Number(officeForm.nightlyRate) || 0);
          const estGst = Number(
            ((estRoomTotal * parsedGstRate) / 100).toFixed(2)
          );
          const estGrandTotal = estRoomTotal + estGst;
          const estBalance = Math.max(
            0,
            estGrandTotal - (Number(officeForm.advancePaid) || 0)
          );

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <div className="max-h-[92svh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
                <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                  <h3 className="text-lg font-bold text-[#121312]">
                    Room Assignment &amp; Check-In
                  </h3>
                  <button
                    type="button"
                    onClick={() => setAssigningBooking(null)}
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

                {/* Structured Guest Details */}
                <div className="mt-4 rounded-xl border border-stone-200 bg-[#fafaf8] p-3.5">
                  <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
                    <div>
                      <span className="font-semibold text-[#5a5f58]">Name: </span>
                      <span className="font-bold text-[#121312]">
                        {assigningBooking.guest.fullName}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">Phone: </span>
                      <span className="font-mono font-semibold text-[#121312]">
                        {assigningBooking.guest.phone}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">Email: </span>
                      <span className="text-[#121312]">
                        {assigningBooking.guest.email || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">
                        Nationality:{" "}
                      </span>
                      <span className="text-[#121312]">
                        {assigningBooking.guest.nationality || "Indian"}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">
                        ID Type:{" "}
                      </span>
                      <span className="text-[#121312]">
                        {assigningBooking.guest.idProofType?.replace("_", " ") ||
                          "—"}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">
                        ID Number:{" "}
                      </span>
                      <span className="font-mono text-[#121312]">
                        {assigningBooking.guest.idProofNumber || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">
                        Check-In:{" "}
                      </span>
                      <span className="text-[#121312]">
                        {formatDateShort(assigningBooking.checkInExpected)}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">
                        Check-Out:{" "}
                      </span>
                      <span className="text-[#121312]">
                        {formatDateShort(assigningBooking.checkOutExpected)} (
                        {stayNights}N)
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">
                        Guests:{" "}
                      </span>
                      <span className="text-[#121312]">
                        {assigningBooking.adults} Adult
                        {assigningBooking.adults > 1 ? "s" : ""}
                        {assigningBooking.children > 0
                          ? `, ${assigningBooking.children} Child`
                          : ""}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5a5f58]">
                        Booking Code:{" "}
                      </span>
                      <span className="font-mono font-semibold text-[#121312]">
                        {assigningBooking.bookingCode}
                      </span>
                    </div>
                    {assigningBooking.vehicleNumber && (
                      <div>
                        <span className="font-semibold text-[#5a5f58]">
                          Vehicle:{" "}
                        </span>
                        <span className="font-mono text-[#121312]">
                          {assigningBooking.vehicleNumber}
                        </span>
                      </div>
                    )}
                    {assigningBooking.guest.address && (
                      <div className="sm:col-span-2">
                        <span className="font-semibold text-[#5a5f58]">
                          Address:{" "}
                        </span>
                        <span className="text-[#121312]">
                          {assigningBooking.guest.address}
                        </span>
                      </div>
                    )}
                  </div>

                  {(assigningBooking.guest.signatureDataUrl ||
                    assigningBooking.guest.idProofDataUrl) && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-200 pt-2.5">
                      {assigningBooking.guest.signatureDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setIdPreview({
                              guestName: assigningBooking.guest.fullName,
                              fileName: "Guest Signature",
                              dataUrl: assigningBooking.guest.signatureDataUrl!,
                              isSignature: true,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#121312] transition hover:bg-stone-50"
                        >
                          <PenTool className="h-3.5 w-3.5 text-[#648237]" />
                          View Signature
                        </button>
                      )}
                      {assigningBooking.guest.idProofDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setIdPreview({
                              guestName: assigningBooking.guest.fullName,
                              fileName:
                                assigningBooking.guest.idProofFileName ||
                                "ID Document",
                              dataUrl: assigningBooking.guest.idProofDataUrl!,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#121312] transition hover:bg-stone-50"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#648237]" />
                          View ID Document
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={submitOfficeAssignment}
                  className="mt-4 space-y-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-stone-700">
                        Available Room *
                      </label>
                      {hotel.availableRooms.length > 0 ? (
                        <CustomSelect
                          value={officeForm.roomNumber}
                          onChange={(roomNo) =>
                            setOfficeForm({
                              ...officeForm,
                              roomNumber: roomNo,
                            })
                          }
                          size="lg"
                          className="w-full"
                          ariaLabel="Select available room"
                          options={[
                            { value: "", label: "Select room..." },
                            ...hotel.availableRooms.map((r) => ({
                              value: r.roomNumber,
                              label: `#${r.roomNumber} — ${r.roomType} (Fl ${r.floor})`,
                            })),
                          ]}
                        />
                      ) : (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800">
                          No available rooms right now.
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-stone-700">
                        Lead Source *
                      </label>
                      <CustomSelect
                        value={officeForm.leadSource}
                        onChange={(src) =>
                          setOfficeForm({
                            ...officeForm,
                            leadSource: src,
                          })
                        }
                        size="lg"
                        className="w-full"
                        ariaLabel="Lead Acquisition Source"
                        options={[
                          {
                            value: "Walk-in Direct",
                            label: "Walk-in Direct (Front Desk)",
                          },
                          { value: "MakeMyTrip", label: "MakeMyTrip" },
                          { value: "Goibibo", label: "Goibibo" },
                          { value: "Booking.com", label: "Booking.com" },
                          { value: "Airbnb", label: "Airbnb" },
                          { value: "Agoda", label: "Agoda" },
                          {
                            value: "Phone / Direct Call",
                            label: "Phone / Direct Call",
                          },
                          { value: "Corporate", label: "Corporate" },
                          { value: "Travel Agent", label: "Travel Agent" },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-stone-700">
                        <Clock className="h-3 w-3 text-stone-400" />
                        Check-In Time
                      </label>
                      <input
                        type="time"
                        value={officeForm.checkInTime}
                        onChange={(e) =>
                          setOfficeForm({
                            ...officeForm,
                            checkInTime: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-stone-700">
                        <Clock className="h-3 w-3 text-stone-400" />
                        Check-Out Time
                      </label>
                      <input
                        type="time"
                        value={officeForm.checkOutTime}
                        onChange={(e) =>
                          setOfficeForm({
                            ...officeForm,
                            checkOutTime: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-stone-700">
                        Nightly Tariff (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        placeholder="e.g., 2800"
                        value={officeForm.nightlyRate}
                        onChange={(e) =>
                          setOfficeForm({
                            ...officeForm,
                            nightlyRate: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm font-semibold outline-none focus:border-[#7c9a4d]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-stone-700">
                        GST (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={officeForm.gstRate}
                        onChange={(e) =>
                          setOfficeForm({
                            ...officeForm,
                            gstRate: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm font-semibold outline-none focus:border-[#7c9a4d]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-stone-700">
                        Advance Paid (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={officeForm.advancePaid}
                        onChange={(e) =>
                          setOfficeForm({
                            ...officeForm,
                            advancePaid: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm outline-none focus:border-[#7c9a4d]"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#fafaf8] px-3.5 py-2.5 text-xs">
                    <div className="flex justify-between text-[#5a5f58]">
                      <span>
                        Est. Stay ({stayNights}N + {parsedGstRate}% GST)
                      </span>
                      <span className="font-mono font-semibold text-[#121312]">
                        {formatINR(estGrandTotal)}
                      </span>
                    </div>
                    <div className="mt-1 flex justify-between font-bold text-[#536c2c]">
                      <span>Est. Balance at Checkout</span>
                      <span className="font-mono">{formatINR(estBalance)}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !officeForm.roomNumber.trim() ||
                      !(Number(officeForm.nightlyRate) > 0)
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#7c9a4d] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#648237] disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <BedDouble className="h-4 w-4" />
                    )}
                    Confirm Room Assignment &amp; Check-In
                  </button>
                </form>
              </div>
            </div>
          );
        })()}

      {/* Attached Document / Signature Preview Lightbox */}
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
              <h3 className="truncate text-sm font-bold text-[#121312]">
                {idPreview.guestName} — {idPreview.fileName}
              </h3>
              <button
                type="button"
                onClick={() => setIdPreview(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className={idPreview.isSignature ? "bg-white p-6" : "bg-[#121312] p-3"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={idPreview.dataUrl}
                alt={idPreview.fileName}
                className="mx-auto max-h-[65vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
