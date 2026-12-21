"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BedDouble, Building2, Loader2, Plus } from "lucide-react";
import { useRealtimeSync } from "@/lib/use-realtime-sync";

type HotelItem = {
  id: string;
  name: string;
  code: string;
  city: string;
  state: string;
  gstRate: string;
  _count: { rooms: number; bookings: number };
};

export function HotelsClient({
  initialHotels,
  isAdmin,
  assignedHotelId,
}: {
  initialHotels: HotelItem[];
  isAdmin: boolean;
  assignedHotelId: string | null;
}) {
  const router = useRouter();
  const [hotels, setHotels] = useState<HotelItem[]>(initialHotels);
  const [error, setError] = useState<string | null>(null);
  const [hotelForm, setHotelForm] = useState({
    name: "",
    code: "",
    city: "",
    state: "",
    gstRate: 12,
  });
  const [roomForm, setRoomForm] = useState({
    hotelId: assignedHotelId || initialHotels[0]?.id || "",
    roomNumber: "",
    floor: "1",
    roomType: "DELUXE",
    basePrice: 2800,
  });
  const [submitting, setSubmitting] = useState(false);

  useRealtimeSync(() => {
    refreshHotels();
  });

  async function refreshHotels() {
    const res = await fetch("/api/hotels");
    const data = await res.json();
    if (res.ok) {
      setHotels(data.hotels);
      if (!roomForm.hotelId && data.hotels[0]?.id) {
        setRoomForm((f) => ({ ...f, hotelId: data.hotels[0].id }));
      }
    }
    router.refresh();
  }

  async function createHotel(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await fetch("/api/hotels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...hotelForm,
        gstRate: Number(hotelForm.gstRate),
      }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error || "Failed to add hotel");
      return;
    }
    setHotelForm({ name: "", code: "", city: "", state: "", gstRate: 12 });
    await refreshHotels();
  }

  async function createRoom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const targetHotelId = isAdmin ? roomForm.hotelId : assignedHotelId;
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...roomForm,
        hotelId: targetHotelId,
        basePrice: Number(roomForm.basePrice),
      }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error || "Failed to add room");
      return;
    }
    setRoomForm((f) => ({ ...f, roomNumber: "" }));
    await refreshHotels();
  }

  const singleHotel = hotels[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
          {isAdmin
            ? "Hotels & Rooms Setup"
            : `Property Rooms — ${singleHotel?.name || "Assigned Hotel"}`}
        </h1>
        <p className="text-sm text-[#5a5f58]">
          {isAdmin
            ? "Add properties under your organization and configure room inventory."
            : "Configure room inventory for your assigned hotel property."}
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className={`grid gap-6 ${isAdmin ? "lg:grid-cols-2" : "max-w-xl"}`}>
        {/* Add Hotel Form — Organization Admin Only */}
        {isAdmin && (
          <form
            onSubmit={createHotel}
            className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
              <Building2 className="h-4 w-4 text-[#648237]" />
              Add New Hotel Property
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <input
                required
                value={hotelForm.name}
                onChange={(e) =>
                  setHotelForm({ ...hotelForm, name: e.target.value })
                }
                placeholder="Hotel Name (e.g., StayOS Grand)"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
              />
              <input
                required
                value={hotelForm.code}
                onChange={(e) =>
                  setHotelForm({ ...hotelForm, code: e.target.value })
                }
                placeholder="Short Code (e.g., BLR-02)"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase outline-none focus:border-[#7c9a4d]"
              />
              <input
                required
                value={hotelForm.city}
                onChange={(e) =>
                  setHotelForm({ ...hotelForm, city: e.target.value })
                }
                placeholder="City"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
              />
              <input
                required
                value={hotelForm.state}
                onChange={(e) =>
                  setHotelForm({ ...hotelForm, state: e.target.value })
                }
                placeholder="State"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
              />
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#5a5f58]">
                  GST Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  value={hotelForm.gstRate}
                  onChange={(e) =>
                    setHotelForm({
                      ...hotelForm,
                      gstRate: Number(e.target.value),
                    })
                  }
                  className="w-32 rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add Hotel
            </button>
          </form>
        )}

        {/* Add Room Form */}
        <form
          onSubmit={createRoom}
          className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
            <BedDouble className="h-4 w-4 text-[#648237]" />
            Add Room{isAdmin ? " to Hotel" : ` to ${singleHotel?.name || "Hotel"}`}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {isAdmin && (
              <select
                required
                value={roomForm.hotelId}
                onChange={(e) =>
                  setRoomForm({ ...roomForm, hotelId: e.target.value })
                }
                className="sm:col-span-2 rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
              >
                <option value="">Select Hotel</option>
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.code})
                  </option>
                ))}
              </select>
            )}
            <input
              required
              value={roomForm.roomNumber}
              onChange={(e) =>
                setRoomForm({ ...roomForm, roomNumber: e.target.value })
              }
              placeholder="Room # (e.g., 103)"
              className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
            />
            <input
              required
              value={roomForm.floor}
              onChange={(e) =>
                setRoomForm({ ...roomForm, floor: e.target.value })
              }
              placeholder="Floor (e.g., 1)"
              className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
            />
            <select
              value={roomForm.roomType}
              onChange={(e) =>
                setRoomForm({ ...roomForm, roomType: e.target.value })
              }
              className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
            >
              <option value="STANDARD">Standard</option>
              <option value="DELUXE">Deluxe</option>
              <option value="SUITE">Suite</option>
              <option value="EXECUTIVE">Executive</option>
            </select>
            <input
              type="number"
              required
              min={100}
              value={roomForm.basePrice}
              onChange={(e) =>
                setRoomForm({
                  ...roomForm,
                  basePrice: Number(e.target.value),
                })
              }
              placeholder="Base Tariff (₹)"
              className="rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm outline-none focus:border-[#7c9a4d]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !hotels.length}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#648237] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#536c2c] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> Add Room
          </button>
        </form>
      </div>

      {/* Existing Hotels List */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <h2 className="text-sm font-bold text-[#121312]">
          {isAdmin ? `Your Properties (${hotels.length})` : "Property Summary"}
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {hotels.map((h) => (
            <div
              key={h.id}
              className="rounded-xl border border-stone-200 bg-[#fafaf8] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#121312]">{h.name}</span>
                <span className="rounded-md bg-[#e5efd4] px-2 py-0.5 font-mono text-[10px] font-bold text-[#536c2c]">
                  {h.code}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#5a5f58]">
                {h.city}, {h.state} • GST {h.gstRate}%
              </p>
              <p className="mt-2 font-mono text-xs font-semibold text-stone-700">
                {h._count.rooms} Rooms • {h._count.bookings} Bookings
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
