"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Edit3,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { HotelQuotaInfo } from "@/lib/plans";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { HotelLogoPicker } from "@/components/HotelLogoPicker";
import { BuyLoginsModal } from "@/components/BuyLoginsModal";

type HotelItem = {
  id: string;
  name: string;
  code: string;
  city: string;
  state: string;
  gstRate: string;
  logoDataUrl: string | null;
  _count: { rooms: number; bookings: number };
};

export function HotelsClient({
  initialHotels,
  isAdmin,
  initialQuota,
  bypassRazorpay,
}: {
  initialHotels: HotelItem[];
  isAdmin: boolean;
  initialQuota: HotelQuotaInfo | null;
  bypassRazorpay: boolean;
}) {
  const router = useRouter();
  const [hotels, setHotels] = useState<HotelItem[]>(initialHotels);
  const [quota, setQuota] = useState<HotelQuotaInfo | null>(initialQuota);
  const [buyModalOpen, setBuyModalOpen] = useState(false);
  const [editingHotel, setEditingHotel] = useState<HotelItem | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    logoDataUrl: null as string | null,
  });
  const [deletingHotel, setDeletingHotel] = useState<HotelItem | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hotelForm, setHotelForm] = useState({
    name: "",
    logoDataUrl: null as string | null,
  });
  const [submitting, setSubmitting] = useState(false);

  useRealtimeSync(() => {
    refreshHotels();
  });

  async function refreshHotels() {
    const res = await fetch("/api/hotels");
    if (res.ok) {
      const data = await res.json();
      setHotels(data.hotels);
      if (data.quota) {
        setQuota(data.quota);
      }
    }
    router.refresh();
  }

  async function createHotel(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await fetch("/api/hotels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: hotelForm.name,
        logoDataUrl: hotelForm.logoDataUrl,
      }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error || "Failed to add hotel");
      if (data.code === "HOTEL_QUOTA_REACHED") {
        await refreshHotels();
        setBuyModalOpen(true);
      }
      return;
    }
    setHotelForm({ name: "", logoDataUrl: null });
    await refreshHotels();
  }

  function openEditModal(hotel: HotelItem) {
    setModalError(null);
    setEditForm({
      name: hotel.name,
      logoDataUrl: hotel.logoDataUrl,
    });
    setEditingHotel(hotel);
  }

  async function saveHotelEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingHotel) return;
    setModalError(null);
    setActionBusy(true);
    try {
      const res = await fetch(`/api/hotels/${editingHotel.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name,
          logoDataUrl: editForm.logoDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "Failed to update hotel");
        setActionBusy(false);
        return;
      }
      setEditingHotel(null);
      setNotice(`Updated hotel "${data.hotel.name}".`);
      await refreshHotels();
    } catch {
      setModalError("Network error while updating hotel.");
    } finally {
      setActionBusy(false);
    }
  }

  async function confirmDeleteHotel() {
    if (!deletingHotel) return;
    setModalError(null);
    setActionBusy(true);
    try {
      const res = await fetch(`/api/hotels/${deletingHotel.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "Failed to delete hotel");
        setActionBusy(false);
        return;
      }
      const deletedName = deletingHotel.name;
      setDeletingHotel(null);
      setNotice(
        `Deleted "${deletedName}". Your hotel slot is now free to use.`
      );
      await refreshHotels();
    } catch {
      setModalError("Network error while deleting hotel.");
    } finally {
      setActionBusy(false);
    }
  }

  const maxHotels = quota?.maxHotels ?? 5;
  const remainingSlots = Math.max(0, maxHotels - hotels.length);
  const isAtLimit = isAdmin && quota !== null && hotels.length >= maxHotels;
  const usagePct = Math.min(
    100,
    Math.round((hotels.length / Math.max(1, maxHotels)) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
            Hotels Setup
          </h1>
          <p className="text-sm text-[#5a5f58]">
            Add properties under your organization. Front desk enters room numbers
            and nightly rates directly at check-in.
          </p>
        </div>

        {isAdmin && quota && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-xs">
            <div className="min-w-44 space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-[#5a5f58]">
                  Hotel &amp; Login Quota
                </span>
                <span
                  className={`font-mono font-bold ${
                    isAtLimit ? "text-amber-700" : "text-[#121312]"
                  }`}
                >
                  {hotels.length} / {maxHotels} used
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                <div
                  className={`h-full rounded-full transition-all ${
                    isAtLimit ? "bg-amber-500" : "bg-[#7c9a4d]"
                  }`}
                  style={{ width: `${usagePct}%` }}
                />
              </div>
              <p className="text-[11px] text-[#5a5f58]">
                {quota.planName} Plan •{" "}
                {isAtLimit
                  ? "Limit reached — buy logins to expand"
                  : `${remainingSlots} hotel slot${remainingSlots === 1 ? "" : "s"} remaining`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setBuyModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#121312] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-stone-800"
            >
              <CreditCard className="h-3.5 w-3.5 text-[#b5d285]" />
              Buy More Logins
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#cde0ad] bg-[#f2f6ea] p-3 text-xs font-semibold text-[#536c2c]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          <span>{error}</span>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setBuyModalOpen(true)}
              className="rounded-lg bg-rose-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-800"
            >
              + Buy More Logins
            </button>
          )}
        </div>
      )}

      {/* Add Hotel Form — Full-width Top Card */}
      {isAdmin && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
              <Building2 className="h-4 w-4 text-[#648237]" />
              Add New Hotel Property
            </div>
            {quota && (
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                  isAtLimit
                    ? "border border-amber-200 bg-amber-50 text-amber-800"
                    : "border border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c]"
                }`}
              >
                {hotels.length} / {maxHotels} Hotels
              </span>
            )}
          </div>

          {isAtLimit ? (
            <div className="mt-4 flex flex-col justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-[#121312]">
                    All {maxHotels} Hotel Slots Used
                  </h3>
                  <p className="text-xs leading-relaxed text-[#5a5f58]">
                    Your organization currently has{" "}
                    <strong className="text-[#121312]">
                      {maxHotels} hotel login{maxHotels === 1 ? "" : "s"}
                    </strong>{" "}
                    (1 hotel property per login). Buy 1 or more additional
                    logins right here to add more properties immediately.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setBuyModalOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#648237]"
              >
                <Sparkles className="h-4 w-4" />
                Buy 1 or More Logins to Add Hotels
              </button>
            </div>
          ) : (
            <form onSubmit={createHotel} className="mt-4">
              <div className="grid items-start gap-5 md:grid-cols-12">
                <div className="space-y-4 md:col-span-5">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                      Hotel Name
                    </label>
                    <input
                      required
                      value={hotelForm.name}
                      onChange={(e) =>
                        setHotelForm({ ...hotelForm, name: e.target.value })
                      }
                      placeholder="e.g., StayOS Grand"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      Add Hotel
                    </button>

                    {quota && (
                      <button
                        type="button"
                        onClick={() => setBuyModalOpen(true)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#536c2c] hover:underline"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Buy more logins
                      </button>
                    )}
                  </div>
                </div>

                <div className="md:col-span-7">
                  <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                    Hotel Logo
                  </label>
                  <HotelLogoPicker
                    value={hotelForm.logoDataUrl}
                    onChange={(logoDataUrl) =>
                      setHotelForm((prev) => ({ ...prev, logoDataUrl }))
                    }
                  />
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Existing Hotels Table — Below Add Hotel */}
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-6 py-4">
          <h2 className="text-sm font-bold text-[#121312]">
            Your Properties ({hotels.length})
          </h2>
          <span className="text-xs text-[#5a5f58]">
            Manage hotel names, logos, and property slots
          </span>
        </div>

        {hotels.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5a5f58]">
            No hotel properties added yet. Create your first hotel above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-[#fafaf8] text-[11px] font-bold uppercase tracking-wider text-[#5a5f58]">
                <tr>
                  <th className="w-12 px-6 py-3">#</th>
                  <th className="px-4 py-3">Hotel</th>
                  {isAdmin && (
                    <th className="px-6 py-3 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {hotels.map((h, idx) => (
                  <tr
                    key={h.id}
                    className="transition hover:bg-[#fafaf8]/80"
                  >
                    <td className="px-6 py-3.5 font-mono text-xs text-stone-400">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        {h.logoDataUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={h.logoDataUrl}
                            alt={h.name}
                            className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-1"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-[#fafaf8] text-[#648237]">
                            <Building2 className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 font-bold text-[#121312]">
                          {h.name}
                        </div>
                      </div>
                    </td>
                    {isAdmin && (
                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(h)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#121312] transition hover:bg-stone-50"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#648237]" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModalError(null);
                              setDeletingHotel(h);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Hotel Modal */}
      {isAdmin && editingHotel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4"
          onClick={() => !actionBusy && setEditingHotel(null)}
        >
          <div
            className="max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-4 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#121312]">
                  Edit Hotel Property
                </h3>
                <p className="text-xs text-[#5a5f58]">
                  {editingHotel.name}
                </p>
              </div>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setEditingHotel(null)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={saveHotelEdit} className="mt-4 space-y-4">
              {modalError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {modalError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Hotel Name
                </label>
                <input
                  required
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                  placeholder="e.g., StayOS Grand"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                />
              </div>

              <HotelLogoPicker
                value={editForm.logoDataUrl}
                onChange={(logoDataUrl) =>
                  setEditForm((prev) => ({ ...prev, logoDataUrl }))
                }
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setEditingHotel(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-[#5a5f58] hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-60"
                >
                  {actionBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Hotel Confirmation Modal */}
      {isAdmin && deletingHotel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => !actionBusy && setDeletingHotel(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#121312]">
                  Delete {deletingHotel.name}?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5a5f58]">
                  {deletingHotel._count.bookings > 0 ||
                  deletingHotel._count.rooms > 0
                    ? `This will permanently delete "${deletingHotel.name}" along with ${deletingHotel._count.bookings} booking/invoice record(s), unassign linked staff logins, and free 1 hotel slot.`
                    : `This will permanently remove "${deletingHotel.name}" and free up 1 hotel slot in your quota.`}
                </p>
              </div>
            </div>

            {modalError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {modalError}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setDeletingHotel(null)}
                className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-[#5a5f58] hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={confirmDeleteHotel}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {actionBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Delete Hotel
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && buyModalOpen && quota && (
        <BuyLoginsModal
          quota={quota}
          usedHotels={hotels.length}
          bypassRazorpay={bypassRazorpay}
          onClose={() => setBuyModalOpen(false)}
          onSuccess={async (res) => {
            setBuyModalOpen(false);
            setError(null);
            setQuota((prev) =>
              prev
                ? {
                    ...prev,
                    maxHotels: res.maxHotels,
                    maxLogins: res.maxLogins,
                    subscriptionStatus: "ACTIVE",
                  }
                : prev
            );
            setNotice(
              `+${res.addedLogins} hotel login${res.addedLogins > 1 ? "s" : ""} added on your ${res.planName} plan! You can now add up to ${res.maxHotels} hotels.`
            );
            await refreshHotels();
          }}
        />
      )}
    </div>
  );
}
