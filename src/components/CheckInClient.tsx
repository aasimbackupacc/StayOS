"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Loader2,
  Lock,
  Minus,
  Pin,
  PinOff,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { calculateNights } from "@/lib/utils";
import { IdDocumentCapture } from "@/components/IdDocumentCapture";
import { SignaturePad } from "@/components/SignaturePad";
import { setCheckInPinned, useIsCheckInPinned } from "@/lib/kiosk-pin";

type CheckInHotelItem = {
  id: string;
  name: string;
  code: string;
  city: string;
};

type WizardStep = 1 | 2 | 3;

const STEPS: { step: WizardStep; title: string; subtitle: string }[] = [
  { step: 1, title: "Guest Details", subtitle: "Name & contact" },
  { step: 2, title: "Stay & Party", subtitle: "Dates & guests" },
  { step: 3, title: "ID & Signature", subtitle: "Verify & sign" },
];

function getDefaultStayDates() {
  const now = new Date();
  return {
    today: now.toISOString().slice(0, 10),
    tomorrow: new Date(now.getTime() + 86400000).toISOString().slice(0, 10),
  };
}

function createInitialForm() {
  const { today, tomorrow } = getDefaultStayDates();
  return {
    fullName: "",
    phone: "",
    email: "",
    nationality: "Indian",
    address: "",
    idProofType: "AADHAAR" as
      | "AADHAAR"
      | "PASSPORT"
      | "DRIVING_LICENSE"
      | "VOTER_ID",
    idProofNumber: "",
    idProofFileName: "",
    idProofDataUrl: "",
    signatureDataUrl: "",
    checkInExpected: today,
    checkOutExpected: tomorrow,
    adults: 2,
    children: 0,
    vehicleNumber: "",
  };
}

export function CheckInClient({
  hotels,
  isAdmin,
  initialHotelId,
  unassignedNotice = false,
}: {
  hotels: CheckInHotelItem[];
  isAdmin: boolean;
  initialHotelId?: string;
  unassignedNotice?: boolean;
}) {
  const router = useRouter();
  const isPinned = useIsCheckInPinned();
  const [selectedHotelId, setSelectedHotelId] = useState(
    initialHotelId || hotels[0]?.id || ""
  );
  const [step, setStep] = useState<WizardStep>(1);
  const [formKey, setFormKey] = useState(0);
  const [form, setForm] = useState(createInitialForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unpinDialogOpen, setUnpinDialogOpen] = useState(false);
  const [submittedGuest, setSubmittedGuest] = useState<{
    guestName: string;
    bookingCode: string;
    hotelName: string;
  } | null>(null);

  const hotel = useMemo(
    () =>
      isAdmin
        ? hotels.find((h) => h.id === selectedHotelId) || hotels[0]
        : hotels[0],
    [hotels, isAdmin, selectedHotelId]
  );

  const stayNights = calculateNights(
    new Date(form.checkInExpected),
    new Date(form.checkOutExpected)
  );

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
            ? "Add a hotel property first before opening guest check-in."
            : "Your assigned property is not available yet. Contact your Organization Admin."}
        </p>
        <Link
          href={isAdmin ? "/dashboard/hotels" : "/dashboard"}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#648237]"
        >
          {isAdmin ? "Go to Hotels & Rooms" : "Back to Room Board"}
        </Link>
      </div>
    );
  }

  function handlePinToggle() {
    if (isPinned) {
      setUnpinDialogOpen(true);
    } else {
      setCheckInPinned(true);
      if (typeof document !== "undefined" && !document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      }
    }
  }

  function confirmUnpin() {
    setCheckInPinned(false);
    setUnpinDialogOpen(false);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function validateStep(targetStep: WizardStep): boolean {
    if (targetStep === 1) {
      if (form.fullName.trim().length < 2) {
        setError("Please enter the guest's full name.");
        return false;
      }
      if (form.phone.trim().length < 7) {
        setError("Please enter a valid mobile phone number.");
        return false;
      }
    }
    if (targetStep === 2) {
      if (!form.checkInExpected || !form.checkOutExpected) {
        setError("Please select both check-in and check-out dates.");
        return false;
      }
      if (new Date(form.checkOutExpected) < new Date(form.checkInExpected)) {
        setError("Check-out date cannot be before check-in date.");
        return false;
      }
    }
    return true;
  }

  function goToStep(nextStep: WizardStep) {
    setError(null);
    if (nextStep > step) {
      if (!validateStep(step)) return;
      if (nextStep === 3 && step === 1 && !validateStep(2)) return;
    }
    setStep(nextStep);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!hotel) return;

    if (!validateStep(1) || !validateStep(2)) return;

    if (!form.signatureDataUrl) {
      setError("Please sign in the Guest Signature box before submitting.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: hotel.id,
          guest: {
            fullName: form.fullName,
            phone: form.phone,
            email: form.email,
            nationality: form.nationality,
            address: form.address,
            idProofType: form.idProofType,
            idProofNumber: form.idProofNumber,
            idProofFileName: form.idProofFileName,
            idProofDataUrl: form.idProofDataUrl,
            signatureDataUrl: form.signatureDataUrl,
          },
          checkInExpected: form.checkInExpected,
          checkOutExpected: form.checkOutExpected,
          adults: Number(form.adults),
          children: Number(form.children),
          vehicleNumber: form.vehicleNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Check-in submission failed");

      setSubmittedGuest({
        guestName: form.fullName.trim(),
        bookingCode: data.booking.bookingCode,
        hotelName: hotel.name,
      });
      setForm(createInitialForm());
      setStep(1);
      setFormKey((k) => k + 1);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error during check-in");
    } finally {
      setBusy(false);
    }
  }

  const backHref = isAdmin ? `/dashboard?hotelId=${hotel.id}` : "/dashboard";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      {/* Compact Header Bar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          {!isPinned && (
            <Link
              href={backHref}
              className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 transition hover:text-[#648237]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Front Desk
            </Link>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[#121312] sm:text-2xl">
              Welcome to {hotel.name}
            </h1>
            <span className="rounded-full bg-[#f2f6ea] px-2.5 py-0.5 text-[11px] font-semibold text-[#536c2c]">
              Guest Self Check-In
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          {isAdmin && !isPinned ? (
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-stone-500" />
              <select
                value={hotel.id}
                onChange={(e) => {
                  setSelectedHotelId(e.target.value);
                  setError(null);
                }}
                aria-label="Select hotel for guest tablet check-in"
                className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#121312] shadow-xs outline-none focus:border-[#7c9a4d]"
              >
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.code}) — {h.city}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 shadow-xs">
              <Building2 className="h-3.5 w-3.5 text-[#648237]" />
              <span>
                {hotel.name}{" "}
                <span className="font-mono text-stone-500">({hotel.code})</span>
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handlePinToggle}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold shadow-xs transition ${
              isPinned
                ? "border border-stone-300 bg-[#121312] text-white hover:bg-stone-800"
                : "border border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c] hover:bg-[#e5efd4]"
            }`}
          >
            {isPinned ? (
              <>
                <PinOff className="h-3.5 w-3.5" />
                Unpin Kiosk
              </>
            ) : (
              <>
                <Pin className="h-3.5 w-3.5" />
                Pin Tablet View
              </>
            )}
          </button>
        </div>
      </div>

      {/* Confirmation Screen After Guest Submits */}
      {submittedGuest ? (
        <div className="rounded-3xl border border-[#cde0ad] bg-white p-8 text-center shadow-sm sm:p-12">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e5efd4] text-[#648237]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="mt-5 text-2xl font-bold text-[#121312]">
            Thank You, {submittedGuest.guestName}!
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5a5f58]">
            Your check-in details for{" "}
            <span className="font-semibold text-[#121312]">
              {submittedGuest.hotelName}
            </span>{" "}
            have been received. Please step to the Front Desk for room
            assignment and key handover.
          </p>
          <div className="mx-auto mt-5 inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-[#fafaf8] px-4 py-2 text-xs">
            <span className="font-semibold text-stone-500">Reference:</span>
            <span className="font-mono font-bold text-[#536c2c]">
              {submittedGuest.bookingCode}
            </span>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setSubmittedGuest(null)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7c9a4d] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#648237]"
            >
              <Sparkles className="h-4 w-4" />
              Start Next Guest Check-In
            </button>
            {!isPinned && (
              <Link
                href={backHref}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-700 hover:bg-[#fafaf8]"
              >
                Go to Front Desk
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 3-Part Progress Stepper */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-xs">
            {STEPS.map((item) => {
              const isCurrent = step === item.step;
              const isCompleted = step > item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => goToStep(item.step)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                    isCurrent
                      ? "bg-[#7c9a4d] text-white shadow-xs"
                      : isCompleted
                        ? "bg-[#f2f6ea] text-emerald-900 hover:bg-[#e5efd4]/80"
                        : "text-stone-500 hover:bg-[#fafaf8]"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                      isCurrent
                        ? "bg-white/20 text-white"
                        : isCompleted
                          ? "bg-[#648237] text-white"
                          : "bg-stone-100 text-[#5a5f58]"
                    }`}
                  >
                    {isCompleted ? <Check className="h-4 w-4" /> : item.step}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{item.title}</p>
                    <p
                      className={`hidden truncate text-[11px] sm:block ${
                        isCurrent
                          ? "text-[#e5efd4]"
                          : isCompleted
                            ? "text-[#536c2c]"
                            : "text-stone-400"
                      }`}
                    >
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <form
            key={formKey}
            onSubmit={handleSubmit}
            className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6"
          >
            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            {/* PART 1: GUEST DETAILS */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-[#121312]">
                      Part 1 — Guest Details
                    </h2>
                    <p className="text-xs text-stone-500">
                      Enter your contact information for registration.
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-stone-400">
                    Step 1 of 3
                  </span>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Full Name *
                    </label>
                    <input
                      required
                      autoFocus
                      value={form.fullName}
                      onChange={(e) =>
                        setForm({ ...form, fullName: e.target.value })
                      }
                      placeholder="e.g. Rahul Sharma"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Mobile Phone Number *
                    </label>
                    <input
                      required
                      value={form.phone}
                      onChange={(e) =>
                        setForm({ ...form, phone: e.target.value })
                      }
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      placeholder="guest@example.com"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Nationality
                    </label>
                    <input
                      value={form.nationality}
                      onChange={(e) =>
                        setForm({ ...form, nationality: e.target.value })
                      }
                      placeholder="Indian"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                      <Car className="h-3.5 w-3.5 text-stone-400" />
                      Vehicle No. (Optional)
                    </label>
                    <input
                      value={form.vehicleNumber}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          vehicleNumber: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="e.g. MH-01-AB-9988"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono text-sm uppercase outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Residential City &amp; Address
                    </label>
                    <input
                      value={form.address}
                      onChange={(e) =>
                        setForm({ ...form, address: e.target.value })
                      }
                      placeholder="e.g. 42 MG Road, Bangalore, Karnataka"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-stone-100 pt-4">
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#7c9a4d] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#648237]"
                  >
                    Next: Stay &amp; Party
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* PART 2: STAY DATES & PARTY */}
            {step === 2 && (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-[#121312]">
                      Part 2 — Stay Dates &amp; Guests
                    </h2>
                    <p className="text-xs text-stone-500">
                      Confirm your check-in/out dates and number of guests.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#f2f6ea] px-3 py-1 text-xs font-bold text-[#536c2c]">
                    <Calendar className="h-3.5 w-3.5" />
                    {stayNights} Night{stayNights > 1 ? "s" : ""}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Check-In Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={form.checkInExpected}
                      onChange={(e) =>
                        setForm({ ...form, checkInExpected: e.target.value })
                      }
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Check-Out Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={form.checkOutExpected}
                      onChange={(e) =>
                        setForm({ ...form, checkOutExpected: e.target.value })
                      }
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-[#fafaf8]/70 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-stone-800">
                          Adults
                        </p>
                        <p className="text-[11px] text-stone-500">12+ years</p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              adults: Math.max(1, f.adults - 1),
                            }))
                          }
                          aria-label="Decrease adults"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-7 text-center font-mono text-base font-bold text-[#121312]">
                          {form.adults}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              adults: Math.min(10, f.adults + 1),
                            }))
                          }
                          aria-label="Increase adults"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-[#fafaf8]/70 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-stone-800">
                          Children
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Under 12 years
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              children: Math.max(0, f.children - 1),
                            }))
                          }
                          aria-label="Decrease children"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-7 text-center font-mono text-base font-bold text-[#121312]">
                          {form.children}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              children: Math.min(10, f.children + 1),
                            }))
                          }
                          aria-label="Increase children"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-stone-100 pt-4">
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-[#fafaf8]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#7c9a4d] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#648237]"
                  >
                    Next: ID &amp; Signature
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* PART 3: ID PROOF & SIGNATURE */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-[#121312]">
                      Part 3 — ID Proof &amp; Signature
                    </h2>
                    <p className="text-xs text-stone-500">
                      Attach your government ID and sign below to complete.
                    </p>
                  </div>
                  {form.idProofFileName ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f2f6ea] px-2.5 py-0.5 text-[10px] font-bold text-[#536c2c]">
                      <ShieldCheck className="h-3 w-3" /> ID Attached
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-stone-400">
                      Step 3 of 3
                    </span>
                  )}
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Government ID Type *
                    </label>
                    <select
                      value={form.idProofType}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          idProofType: e.target
                            .value as typeof form.idProofType,
                        })
                      }
                      className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#7c9a4d]"
                    >
                      <option value="AADHAAR">Aadhaar Card</option>
                      <option value="PASSPORT">Passport</option>
                      <option value="DRIVING_LICENSE">Driving License</option>
                      <option value="VOTER_ID">Voter ID</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      ID Document Number
                    </label>
                    <input
                      value={form.idProofNumber}
                      onChange={(e) =>
                        setForm({ ...form, idProofNumber: e.target.value })
                      }
                      placeholder="XXXX-XXXX-4589"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[#7c9a4d]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <IdDocumentCapture
                      fileName={form.idProofFileName}
                      dataUrl={form.idProofDataUrl}
                      onChange={(fileName, dataUrl) =>
                        setForm((f) => ({
                          ...f,
                          idProofFileName: fileName,
                          idProofDataUrl: dataUrl,
                        }))
                      }
                      onError={(msg) => setError(msg || null)}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <SignaturePad
                      value={form.signatureDataUrl}
                      onChange={(sig) =>
                        setForm((f) => ({ ...f, signatureDataUrl: sig }))
                      }
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-stone-100 pt-4">
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-[#fafaf8]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#7c9a4d] px-7 py-2.5 text-sm font-bold text-white shadow-sm shadow-[#7c9a4d]/20 transition hover:bg-[#648237] disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Submit Check-In
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Unpin Confirmation Modal */}
      {unpinDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#121312]">
                  Unpin Tablet Check-In View?
                </h3>
                <p className="text-xs text-stone-500">
                  Staff confirmation required
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#5a5f58]">
              Unpinning will restore the navigation sidebar and allow access to
              Front Desk controls. Are you sure you want to exit kiosk mode?
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setUnpinDialogOpen(false)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-[#fafaf8]"
              >
                Stay Pinned
              </button>
              <button
                type="button"
                onClick={confirmUnpin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#121312] px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
              >
                <PinOff className="h-3.5 w-3.5" />
                Yes, Unpin &amp; Show Sidebar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
