"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Globe,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Minus,
  Phone,
  Pin,
  PinOff,
  Plus,
  ShieldCheck,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { calculateNights, formatDateShort } from "@/lib/utils";
import { addDaysToYmd, parseYmd, toLocalYmd } from "@/lib/date-ymd";
import { IdDocumentCapture } from "@/components/IdDocumentCapture";
import { SignaturePad } from "@/components/SignaturePad";
import { StayDateRangePicker } from "@/components/StayDateRangePicker";
import { setCheckInPinned, useIsCheckInPinned } from "@/lib/kiosk-pin";
import { CustomSelect } from "@/components/CustomSelect";
import { COUNTRY_CODES, formatPhoneWithCode } from "@/lib/country-codes";

type CheckInHotelItem = {
  id: string;
  name: string;
  code: string;
  city: string;
  logoDataUrl?: string | null;
};

type WizardStep = 1 | 2 | 3;

const STEPS: {
  step: WizardStep;
  title: string;
  subtitle: string;
  icon: typeof User;
}[] = [
  { step: 1, title: "Guest Details", subtitle: "Name & contact", icon: User },
  {
    step: 2,
    title: "Stay & Party",
    subtitle: "Dates & guests",
    icon: CalendarDays,
  },
  {
    step: 3,
    title: "ID & Signature",
    subtitle: "Verify & sign",
    icon: ShieldCheck,
  },
];

const NIGHT_PRESETS = [1, 2, 3, 5, 7] as const;

const ID_TYPE_LABELS: Record<
  "AADHAAR" | "PASSPORT" | "DRIVING_LICENSE" | "VOTER_ID",
  { label: string; placeholder: string }
> = {
  AADHAAR: { label: "Aadhaar Card", placeholder: "XXXX-XXXX-4589" },
  PASSPORT: { label: "Passport", placeholder: "e.g. Z1234567" },
  DRIVING_LICENSE: { label: "Driving License", placeholder: "MH-01-20200012345" },
  VOTER_ID: { label: "Voter ID", placeholder: "e.g. ABC1234567" },
};

function safeFormatYmd(ymd: string): string {
  const dt = parseYmd(ymd);
  return dt ? formatDateShort(dt) : "—";
}

function getDefaultStayDates() {
  const now = new Date();
  const today = toLocalYmd(now);
  return {
    today,
    tomorrow: addDaysToYmd(today, 1),
  };
}

function createInitialForm() {
  const { today, tomorrow } = getDefaultStayDates();
  return {
    fullName: "",
    countryCode: "+91",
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
    logoDataUrl?: string | null;
    nights: number;
    adults: number;
    children: number;
    checkInExpected: string;
    checkOutExpected: string;
  } | null>(null);

  const hotel = useMemo(
    () =>
      isAdmin
        ? hotels.find((h) => h.id === selectedHotelId) || hotels[0]
        : hotels[0],
    [hotels, isAdmin, selectedHotelId]
  );

  const stayNights =
    /^\d{4}-\d{2}-\d{2}$/.test(form.checkInExpected) &&
    /^\d{4}-\d{2}-\d{2}$/.test(form.checkOutExpected)
      ? calculateNights(
          new Date(form.checkInExpected),
          new Date(form.checkOutExpected)
        )
      : 1;

  if (unassignedNotice) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-xs sm:p-12">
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
      <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-8 text-center sm:p-12">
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
          {isAdmin ? "Go to Hotels" : "Back to Room Board"}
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

  function applyNightPreset(nights: number) {
    const base = form.checkInExpected || getDefaultStayDates().today;
    setForm((f) => ({
      ...f,
      checkInExpected: base,
      checkOutExpected: addDaysToYmd(base, nights),
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!hotel) return;

    if (!validateStep(1) || !validateStep(2)) return;

    if (!form.signatureDataUrl) {
      setError("Please sign in the Guest Signature box before submitting.");
      return;
    }

    const formattedPhone = formatPhoneWithCode(form.countryCode, form.phone);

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
            phone: formattedPhone,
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
        logoDataUrl: hotel.logoDataUrl ?? null,
        nights: stayNights,
        adults: Number(form.adults),
        children: Number(form.children),
        checkInExpected: form.checkInExpected,
        checkOutExpected: form.checkOutExpected,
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
  const progressWidth = step === 1 ? "33.33%" : step === 2 ? "66.66%" : "100%";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      {/* Hospitality Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#121312] p-5 text-white shadow-lg sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[#7c9a4d]/20 blur-3xl"
        />

        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            {hotel.logoDataUrl ? (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white p-1 shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={hotel.logoDataUrl}
                  alt={hotel.name}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#7c9a4d]/40 bg-[#648237]/25 text-[#b8d882] shadow-md">
                <Building2 className="h-7 w-7" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#7c9a4d]/40 bg-[#648237]/25 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#b8d882]">
                  <Sparkles className="h-3 w-3" />
                  Guest Self Check-In
                </span>
                {hotel.city && hotel.city !== "-" && (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-medium text-stone-300">
                    {hotel.city}
                  </span>
                )}
              </div>
              <h1 className="mt-1.5 text-xl leading-snug font-bold tracking-tight text-white sm:text-2xl">
                Welcome to{" "}
                <span className="ml-0.5 font-script text-[1.16em] font-normal tracking-[0.03em] text-[#a8c673]">
                  {hotel.name}
                </span>
              </h1>
              <p className="mt-0.5 text-xs text-stone-400">
                Complete your 3-step guest registration — syncs instantly to
                reception.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {!isPinned && (
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-stone-200 transition hover:bg-white/15 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Front Desk
              </Link>
            )}

            {isAdmin && !isPinned && (
              <CustomSelect
                value={hotel.id}
                onChange={(nextId) => {
                  setSelectedHotelId(nextId);
                  setError(null);
                }}
                icon={<Building2 className="h-3.5 w-3.5 text-[#648237]" />}
                size="sm"
                className="min-w-[175px]"
                ariaLabel="Select hotel for guest tablet check-in"
                options={hotels.map((h) => ({ value: h.id, label: h.name }))}
              />
            )}

            <button
              type="button"
              onClick={handlePinToggle}
              aria-label={isPinned ? "Unpin Tablet View" : "Pin Tablet View"}
              title={isPinned ? "Unpin Tablet View" : "Pin Tablet View"}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl shadow-xs transition ${
                isPinned
                  ? "border border-white/15 bg-white/10 text-[#b8d882] hover:bg-white/15"
                  : "bg-[#7c9a4d] text-white hover:bg-[#648237]"
              }`}
            >
              {isPinned ? (
                <PinOff className="h-4 w-4" />
              ) : (
                <Pin className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Screen After Guest Submits */}
      {submittedGuest ? (
        <div className="overflow-hidden rounded-3xl border border-[#cde0ad] bg-white shadow-sm">
          <div className="bg-gradient-to-r from-[#f2f6ea] via-white to-[#f2f6ea] px-6 py-8 text-center sm:px-10 sm:py-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#648237] text-white shadow-md shadow-[#648237]/25">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-widest text-[#536c2c]">
              Registration Confirmed
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#121312] sm:text-3xl">
              Thank You, {submittedGuest.guestName}!
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#5a5f58]">
              Your check-in pass for{" "}
              <span className="font-semibold text-[#121312]">
                {submittedGuest.hotelName}
              </span>{" "}
              has been sent to Front Desk. Please collect your room keys at
              reception.
            </p>

            {/* Boarding-Pass Summary Strip */}
            <div className="mx-auto mt-6 max-w-md rounded-2xl border border-dashed border-[#b6cf8d] bg-white p-4 text-left shadow-xs">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Reference Code
                </span>
                <span className="rounded-lg bg-[#f2f6ea] px-2.5 py-1 font-mono text-sm font-bold text-[#496027]">
                  {submittedGuest.bookingCode}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[#fafaf8] p-2">
                  <p className="text-[10px] font-semibold uppercase text-stone-400">
                    Check-In
                  </p>
                  <p className="mt-0.5 font-bold text-[#121312]">
                    {safeFormatYmd(submittedGuest.checkInExpected)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#fafaf8] p-2">
                  <p className="text-[10px] font-semibold uppercase text-stone-400">
                    Duration
                  </p>
                  <p className="mt-0.5 font-bold text-[#536c2c]">
                    {submittedGuest.nights} Night
                    {submittedGuest.nights > 1 ? "s" : ""}
                  </p>
                </div>
                <div className="rounded-xl bg-[#fafaf8] p-2">
                  <p className="text-[10px] font-semibold uppercase text-stone-400">
                    Guests
                  </p>
                  <p className="mt-0.5 font-bold text-[#121312]">
                    {submittedGuest.adults}A
                    {submittedGuest.children > 0
                      ? ` • ${submittedGuest.children}C`
                      : ""}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setSubmittedGuest(null)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#648237] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#536c2c]"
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
        </div>
      ) : (
        <div className="space-y-4">
          {/* Elevated 3-Step Progress Stepper */}
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
            <div className="h-1 w-full bg-stone-100">
              <div
                className="h-full bg-[#7c9a4d] transition-all duration-300"
                style={{ width: progressWidth }}
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-2">
              {STEPS.map((item) => {
                const isCurrent = step === item.step;
                const isCompleted = step > item.step;
                const StepIcon = item.icon;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => goToStep(item.step)}
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition sm:px-3.5 ${
                      isCurrent
                        ? "bg-[#648237] text-white shadow-xs"
                        : isCompleted
                          ? "bg-[#f2f6ea] text-[#3f5320] hover:bg-[#e5efd4]"
                          : "text-stone-500 hover:bg-[#fafaf8]"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                        isCurrent
                          ? "bg-white/20 text-white"
                          : isCompleted
                            ? "bg-[#648237] text-white"
                            : "bg-stone-100 text-stone-500"
                      }`}
                    >
                      {isCompleted ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <StepIcon className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">
                        <span className="mr-1 opacity-75">{item.step}.</span>
                        {item.title}
                      </p>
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
          </div>

            {/* Main Multi-Step Registration Form */}
            <form
              key={formKey}
              onSubmit={handleSubmit}
              className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs sm:p-7"
            >
              {error && (
                <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              {/* PART 1: GUEST DETAILS */}
              {step === 1 && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3.5">
                    <div>
                      <h2 className="text-base font-bold text-[#121312] sm:text-lg">
                        Guest Contact Information
                      </h2>
                      <p className="text-xs text-stone-500">
                        Enter primary guest details for digital folio &amp;
                        register.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-600">
                      Step 1 / 3
                    </span>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                        Full Name *
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                        <input
                          required
                          autoFocus
                          value={form.fullName}
                          onChange={(e) =>
                            setForm({ ...form, fullName: e.target.value })
                          }
                          placeholder="e.g. Rahul Sharma"
                          className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#121312] outline-none transition focus:border-[#648237] focus:ring-2 focus:ring-[#7c9a4d]/15"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                        Mobile Phone Number *
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="sm:w-44 sm:shrink-0">
                          <CustomSelect
                            value={form.countryCode}
                            onChange={(code) =>
                              setForm({ ...form, countryCode: code })
                            }
                            size="lg"
                            className="w-full"
                            ariaLabel="Country Code"
                            options={COUNTRY_CODES.map((c) => ({
                              value: c.code,
                              label: c.label,
                            }))}
                          />
                        </div>
                        <div className="relative flex-1">
                          <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                          <input
                            required
                            type="tel"
                            inputMode="tel"
                            value={form.phone}
                            onChange={(e) =>
                              setForm({ ...form, phone: e.target.value })
                            }
                            placeholder="98765 43210"
                            className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-3.5 pl-10 font-mono text-sm text-[#121312] outline-none transition focus:border-[#648237] focus:ring-2 focus:ring-[#7c9a4d]/15"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                        <input
                          type="email"
                          value={form.email}
                          onChange={(e) =>
                            setForm({ ...form, email: e.target.value })
                          }
                          placeholder="guest@example.com"
                          className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#121312] outline-none transition focus:border-[#648237] focus:ring-2 focus:ring-[#7c9a4d]/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                        Nationality
                      </label>
                      <div className="relative">
                        <Globe className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                        <input
                          value={form.nationality}
                          onChange={(e) =>
                            setForm({ ...form, nationality: e.target.value })
                          }
                          placeholder="Indian"
                          className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#121312] outline-none transition focus:border-[#648237] focus:ring-2 focus:ring-[#7c9a4d]/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                        Vehicle No. (Optional)
                      </label>
                      <div className="relative">
                        <Car className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                        <input
                          value={form.vehicleNumber}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              vehicleNumber: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="MH-01-AB-9988"
                          className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-3.5 pl-10 font-mono text-sm uppercase text-[#121312] outline-none transition focus:border-[#648237] focus:ring-2 focus:ring-[#7c9a4d]/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                        Residential City &amp; Address
                      </label>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
                        <input
                          value={form.address}
                          onChange={(e) =>
                            setForm({ ...form, address: e.target.value })
                          }
                          placeholder="42 MG Road, Bangalore, Karnataka"
                          className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#121312] outline-none transition focus:border-[#648237] focus:ring-2 focus:ring-[#7c9a4d]/15"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end border-t border-stone-100 pt-4">
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#648237] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#536c2c]"
                    >
                      Continue to Stay &amp; Party
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* PART 2: STAY DATES & PARTY */}
              {step === 2 && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3.5">
                    <div>
                      <h2 className="text-base font-bold text-[#121312] sm:text-lg">
                        Stay Dates &amp; Guests
                      </h2>
                      <p className="text-xs text-stone-500">
                        Pick stay duration or custom dates and guest count.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2f6ea] px-3 py-1 text-xs font-bold text-[#496027]">
                      <Clock className="h-3.5 w-3.5" />
                      {stayNights} Night{stayNights > 1 ? "s" : ""}
                    </span>
                  </div>

                  {/* Quick Stay Length Presets */}
                  <div>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                      Quick Duration
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {NIGHT_PRESETS.map((n) => {
                        const active = stayNights === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => applyNightPreset(n)}
                            className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                              active
                                ? "border-[#648237] bg-[#f2f6ea] text-[#496027] shadow-2xs"
                                : "border-stone-200 bg-[#fafaf8] text-stone-600 hover:border-stone-300 hover:bg-stone-100"
                            }`}
                          >
                            {n} Night{n > 1 ? "s" : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <StayDateRangePicker
                      checkInExpected={form.checkInExpected}
                      checkOutExpected={form.checkOutExpected}
                      nights={stayNights}
                      onChange={(nextCheckIn, nextCheckOut) =>
                        setForm((f) => ({
                          ...f,
                          checkInExpected: nextCheckIn,
                          checkOutExpected: nextCheckOut,
                        }))
                      }
                    />

                    <div className="grid gap-4 sm:grid-cols-2">

                    <div className="rounded-2xl border border-stone-200 bg-[#fafaf8] p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#536c2c] shadow-2xs ring-1 ring-stone-200">
                            <Users className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#121312]">
                              Adults
                            </p>
                            <p className="text-[11px] text-stone-500">
                              12+ years
                            </p>
                          </div>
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
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 transition hover:bg-stone-100"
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
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 transition hover:bg-stone-100"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-stone-200 bg-[#fafaf8] p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-stone-600 shadow-2xs ring-1 ring-stone-200">
                            <User className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#121312]">
                              Children
                            </p>
                            <p className="text-[11px] text-stone-500">
                              Under 12 years
                            </p>
                          </div>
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
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 transition hover:bg-stone-100"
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
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 transition hover:bg-stone-100"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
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
                      className="inline-flex items-center gap-2 rounded-xl bg-[#648237] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#536c2c]"
                    >
                      Continue to ID &amp; Signature
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* PART 3: ID PROOF & SIGNATURE */}
              {step === 3 && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3.5">
                    <div>
                      <h2 className="text-base font-bold text-[#121312] sm:text-lg">
                        ID Verification &amp; Guest Signature
                      </h2>
                      <p className="text-xs text-stone-500">
                        Attach government ID and sign digitally to complete
                        check-in.
                      </p>
                    </div>
                    {form.idProofFileName ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#f2f6ea] px-2.5 py-1 text-[11px] font-bold text-[#496027]">
                        <ShieldCheck className="h-3.5 w-3.5" /> ID Attached
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-600">
                        Step 3 / 3
                      </span>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                        Government ID Type *
                      </label>
                      <CustomSelect
                        value={form.idProofType}
                        onChange={(nextType) =>
                          setForm({
                            ...form,
                            idProofType: nextType as typeof form.idProofType,
                          })
                        }
                        icon={<CreditCard className="h-3.5 w-3.5 text-[#648237]" />}
                        size="lg"
                        className="w-full"
                        ariaLabel="Government ID Type"
                        options={Object.entries(ID_TYPE_LABELS).map(
                          ([value, cfg]) => ({
                            value,
                            label: cfg.label,
                          })
                        )}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                        ID Document Number
                      </label>
                      <input
                        value={form.idProofNumber}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            idProofNumber: e.target.value.toUpperCase(),
                          })
                        }
                        placeholder={ID_TYPE_LABELS[form.idProofType].placeholder}
                        className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 font-mono text-sm text-[#121312] outline-none transition focus:border-[#648237] focus:ring-2 focus:ring-[#7c9a4d]/15"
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
                      className="inline-flex items-center gap-2 rounded-xl bg-[#648237] px-7 py-3 text-sm font-bold text-white shadow-sm shadow-[#648237]/25 transition hover:bg-[#536c2c] disabled:opacity-60"
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Complete Check-In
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
          <div className="max-h-[92svh] w-full max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-4 shadow-2xl sm:p-6">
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
