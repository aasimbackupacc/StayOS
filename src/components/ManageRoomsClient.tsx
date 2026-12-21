"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  CheckCircle2,
  Layers,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { CustomSelect } from "@/components/CustomSelect";

type HotelOption = {
  id: string;
  name: string;
};

type RoomItem = {
  id: string;
  hotelId: string;
  roomNumber: string;
  floor: string;
  status: "AVAILABLE" | "OCCUPIED" | "CLEANING" | "MAINTENANCE";
  bookingCount: number;
  hotelName: string;
};

export function ManageRoomsClient({
  hotels,
  initialRooms,
}: {
  hotels: HotelOption[];
  initialRooms: RoomItem[];
}) {
  const router = useRouter();
  const [rooms, setRooms] = useState<RoomItem[]>(initialRooms);
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [selectedHotelId, setSelectedHotelId] = useState(hotels[0]?.id || "");
  const [roomNumber, setRoomNumber] = useState("");
  const [floor, setFloor] = useState("");
  const [bulkPrefix, setBulkPrefix] = useState("");
  const [bulkStart, setBulkStart] = useState(101);
  const [bulkEnd, setBulkEnd] = useState(110);
  const [filterHotelId, setFilterHotelId] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useRealtimeSync(() => {
    refreshRooms();
  });

  async function refreshRooms() {
    const res = await fetch("/api/rooms");
    if (res.ok) {
      const data = await res.json();
      const mapped: RoomItem[] = (data.rooms || []).map(
        (r: {
          id: string;
          hotelId: string;
          roomNumber: string;
          floor: string;
          status: RoomItem["status"];
          _count?: { bookings: number };
          hotel: { name: string };
        }) => ({
          id: r.id,
          hotelId: r.hotelId,
          roomNumber: r.roomNumber,
          floor: r.floor,
          status: r.status,
          bookingCount: r._count?.bookings ?? 0,
          hotelName: r.hotel.name,
        })
      );
      setRooms(mapped);
    }
    router.refresh();
  }

  const existingSet = useMemo(() => {
    const set = new Set<string>();
    for (const r of rooms) {
      if (r.hotelId === selectedHotelId) {
        set.add(r.roomNumber.toUpperCase());
      }
    }
    return set;
  }, [rooms, selectedHotelId]);

  const bulkValid =
    Number.isFinite(bulkStart) &&
    Number.isFinite(bulkEnd) &&
    bulkEnd >= bulkStart &&
    bulkEnd - bulkStart + 1 <= 50;

  const bulkCandidates: string[] = [];
  if (bulkValid) {
    const cleanPrefix = bulkPrefix.trim();
    for (let n = bulkStart; n <= bulkEnd; n++) {
      bulkCandidates.push(`${cleanPrefix}${n}`);
    }
  }
  const bulkCreatable = bulkCandidates.filter(
    (num) => !existingSet.has(num.toUpperCase())
  );
  const bulkSkippedCount = bulkCandidates.length - bulkCreatable.length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedHotelId) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const payload =
        mode === "bulk"
          ? {
              mode: "bulk",
              hotelId: selectedHotelId,
              prefix: bulkPrefix.trim(),
              startNumber: Number(bulkStart),
              endNumber: Number(bulkEnd),
              floor: floor.trim() || undefined,
            }
          : {
              mode: "single",
              hotelId: selectedHotelId,
              roomNumber: roomNumber.trim(),
              floor: floor.trim() || undefined,
            };

      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add room");
        return;
      }

      if (mode === "bulk") {
        const skippedNote =
          data.skippedNumbers?.length > 0
            ? ` (${data.skippedNumbers.length} existing skipped)`
            : "";
        setNotice(
          `Added ${data.createdCount} room${
            data.createdCount > 1 ? "s" : ""
          } to ${data.hotelName}${skippedNote}.`
        );
      } else {
        setNotice(`Added Room #${data.room.roomNumber}.`);
        setRoomNumber("");
      }

      await refreshRooms();
    } catch {
      setError("Network error while adding room.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(roomId: string) {
    setError(null);
    setNotice(null);
    setBusyId(roomId);
    try {
      const res = await fetch(`/api/rooms/${roomId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete room");
        return;
      }
      setConfirmDeleteId(null);
      setNotice("Room removed.");
      await refreshRooms();
    } catch {
      setError("Network error while deleting room.");
    } finally {
      setBusyId(null);
    }
  }

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (filterHotelId !== "ALL" && r.hotelId !== filterHotelId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          r.roomNumber.toLowerCase().includes(q) ||
          r.hotelName.toLowerCase().includes(q) ||
          r.floor.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rooms, filterHotelId, searchQuery]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
          Manage Rooms
        </h1>
        <p className="text-sm text-[#5a5f58]">
          Add room numbers individually or by range. Front desk enters nightly
          room rates manually at check-in.
        </p>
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
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Add Rooms Card */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
            <BedDouble className="h-4 w-4 text-[#648237]" />
            Add Rooms to Hotel
          </div>

          <div className="inline-flex rounded-xl border border-stone-200 bg-[#fafaf8] p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode("single");
                setError(null);
              }}
              className={`rounded-lg px-3 py-1.5 transition ${
                mode === "single"
                  ? "bg-white text-[#121312] shadow-2xs"
                  : "text-[#5a5f58] hover:text-[#121312]"
              }`}
            >
              Single Room
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("bulk");
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                mode === "bulk"
                  ? "bg-white text-[#536c2c] shadow-2xs"
                  : "text-[#5a5f58] hover:text-[#121312]"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Add by Range
            </button>
          </div>
        </div>

        {hotels.length === 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <span>Add a hotel property first before adding rooms.</span>
            <Link
              href="/dashboard/hotels"
              className="font-bold text-[#536c2c] hover:underline"
            >
              Go to Manage Hotels &rarr;
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Select Hotel *
                </label>
                <CustomSelect
                  value={selectedHotelId}
                  onChange={(nextId) => {
                    setSelectedHotelId(nextId);
                    setFilterHotelId(nextId);
                  }}
                  size="lg"
                  className="w-full"
                  ariaLabel="Select Hotel"
                  options={hotels.map((h) => ({ value: h.id, label: h.name }))}
                />
              </div>

              {mode === "single" ? (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                      Room Number *
                    </label>
                    <input
                      required
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      placeholder="e.g., 101"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm font-semibold outline-none focus:border-[#7c9a4d]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                      Floor (Optional)
                    </label>
                    <input
                      value={floor}
                      onChange={(e) => setFloor(e.target.value)}
                      placeholder="Auto (e.g., 1)"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm outline-none focus:border-[#7c9a4d]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                      Floor (Optional)
                    </label>
                    <input
                      value={floor}
                      onChange={(e) => setFloor(e.target.value)}
                      placeholder="Auto (e.g., 1)"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm outline-none focus:border-[#7c9a4d]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                      Prefix (Optional)
                    </label>
                    <input
                      value={bulkPrefix}
                      onChange={(e) => setBulkPrefix(e.target.value)}
                      placeholder="e.g., A-"
                      maxLength={8}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm outline-none focus:border-[#7c9a4d]"
                    />
                  </div>
                </>
              )}
            </div>

            {mode === "bulk" && (
              <div className="grid items-end gap-3 rounded-xl border border-stone-200 bg-[#fafaf8] p-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                    From Room # *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={99999}
                    value={bulkStart}
                    onChange={(e) => setBulkStart(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-sm font-bold outline-none focus:border-[#7c9a4d]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                    To Room # *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={99999}
                    value={bulkEnd}
                    onChange={(e) => setBulkEnd(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-sm font-bold outline-none focus:border-[#7c9a4d]"
                  />
                </div>
                <div className="pb-2 text-xs font-semibold text-[#536c2c]">
                  {!bulkValid
                    ? "Enter a range of 1–50 rooms"
                    : bulkCreatable.length === 0
                      ? "All room numbers already exist"
                      : `Will add ${bulkCreatable.length} room${
                          bulkCreatable.length > 1 ? "s" : ""
                        }${
                          bulkSkippedCount > 0
                            ? ` (${bulkSkippedCount} existing skipped)`
                            : ""
                        }`}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                (mode === "bulk" && (!bulkValid || bulkCreatable.length === 0))
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {mode === "bulk"
                ? `Add ${bulkCreatable.length || 0} Room${
                    bulkCreatable.length === 1 ? "" : "s"
                  }`
                : "Add Room"}
            </button>
          </form>
        )}
      </div>

      {/* Rooms Table */}
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
          <div className="text-sm font-bold text-[#121312]">
            Configured Rooms ({filteredRooms.length})
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CustomSelect
              value={filterHotelId}
              onChange={setFilterHotelId}
              size="sm"
              className="min-w-[165px]"
              ariaLabel="Filter rooms by hotel"
              options={[
                { value: "ALL", label: `All Hotels (${rooms.length})` },
                ...hotels.map((h) => ({ value: h.id, label: h.name })),
              ]}
            />

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search room #..."
                className="w-36 rounded-lg border border-stone-300 bg-[#fafaf8] py-1.5 pr-2.5 pl-8 text-xs outline-none focus:border-[#7c9a4d] focus:bg-white"
              />
            </div>
          </div>
        </div>

        {filteredRooms.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#5a5f58]">
            No rooms found. Add room numbers above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-[#fafaf8] text-[11px] font-bold uppercase tracking-wider text-[#5a5f58]">
                <tr>
                  <th className="w-12 px-5 py-3">#</th>
                  <th className="px-4 py-3">Room Number</th>
                  <th className="px-4 py-3">Floor</th>
                  <th className="px-4 py-3">Hotel</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredRooms.map((r, idx) => {
                  const busy = busyId === r.id;
                  const canDelete =
                    r.status !== "OCCUPIED" && r.bookingCount === 0;
                  return (
                    <tr key={r.id} className="transition hover:bg-[#fafaf8]/80">
                      <td className="px-5 py-3.5 font-mono text-stone-400">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-sm font-bold text-[#121312]">
                        #{r.roomNumber}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-stone-600">
                        Floor {r.floor}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#121312]">
                        {r.hotelName}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-md px-2.5 py-1 text-[11px] font-bold ${
                            r.status === "AVAILABLE"
                              ? "bg-[#f2f6ea] text-[#536c2c]"
                              : r.status === "OCCUPIED"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canDelete ? (
                          confirmDeleteId === r.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDelete(r.id)}
                                className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                {busy ? "..." : "Confirm"}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-600"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(r.id)}
                              aria-label={`Delete room ${r.roomNumber}`}
                              className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )
                        ) : (
                          <span className="text-[11px] text-stone-400">
                            {r.status === "OCCUPIED"
                              ? "Occupied"
                              : `${r.bookingCount} stay${
                                  r.bookingCount === 1 ? "" : "s"
                                }`}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
