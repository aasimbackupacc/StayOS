"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CreditCard, Loader2, Plus, Users } from "lucide-react";
import { useRealtimeSync } from "@/lib/use-realtime-sync";

type MemberItem = {
  id: string;
  role: "ORG_ADMIN" | "HOTEL_MANAGER" | "FRONT_DESK";
  user: { id: string; name: string; email: string; isActive: boolean };
  hotel: { id: string; name: string; code: string } | null;
};

type HotelItem = { id: string; name: string; code: string };

type OrgQuota = {
  maxLogins: number;
  maxHotels: number;
  subscriptionStatus: string;
} | null;

export function TeamClient({
  currentUserId,
  initialMembers,
  initialHotels,
  initialOrg,
}: {
  currentUserId: string;
  initialMembers: MemberItem[];
  initialHotels: HotelItem[];
  initialOrg: OrgQuota;
}) {
  const router = useRouter();
  const [members, setMembers] = useState<MemberItem[]>(initialMembers);
  const [hotels] = useState<HotelItem[]>(initialHotels);
  const [org, setOrg] = useState<OrgQuota>(initialOrg);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "FRONT_DESK" as "FRONT_DESK" | "HOTEL_MANAGER" | "ORG_ADMIN",
    hotelId: initialHotels[0]?.id || "",
  });

  useRealtimeSync(() => {
    reloadTeam();
  });

  async function reloadTeam() {
    const res = await fetch("/api/team");
    if (res.ok) {
      const t = await res.json();
      setMembers(t.members);
      setOrg(t.org);
    }
    router.refresh();
  }

  async function createMember(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (form.role !== "ORG_ADMIN" && !form.hotelId) {
      setError(
        "Please select a specific hotel for Front Desk or Hotel Manager logins."
      );
      return;
    }

    setCreating(true);
    const res = await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        hotelId: form.role === "ORG_ADMIN" ? null : form.hotelId,
      }),
    });
    const data = await res.json();
    setCreating(false);
    if (!res.ok) {
      setError(data.error || "Failed to add login");
      return;
    }
    setForm({
      name: "",
      email: "",
      password: "",
      role: "FRONT_DESK",
      hotelId: initialHotels[0]?.id || "",
    });
    await reloadTeam();
  }

  async function updateMember(
    memberId: string,
    payload: { hotelId?: string | null; isActive?: boolean }
  ) {
    setError(null);
    setBusyId(memberId);
    const res = await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, ...payload }),
    });
    const data = await res.json();
    setBusyId(null);
    if (!res.ok) {
      setError(data.error || "Failed to update member");
      return;
    }
    await reloadTeam();
  }

  const requiresHotel = form.role !== "ORG_ADMIN";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
            Team Logins &amp; Seat Quota
          </h1>
          <p className="text-sm text-[#5a5f58]">
            Create isolated logins for each hotel&apos;s front desk and managers.
          </p>
        </div>

        {org && (
          <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-2.5 shadow-xs">
            <div className="text-xs">
              <span className="font-semibold text-stone-500">Hotel Logins Used: </span>
              <span className="font-mono font-bold text-[#121312]">
                {Math.max(0, members.length - 1)} / {org.maxLogins}
              </span>
            </div>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-1 rounded-lg bg-[#7c9a4d] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#648237]"
            >
              <CreditCard className="h-3.5 w-3.5" /> Buy More Logins
            </Link>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <form
        onSubmit={createMember}
        className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
            <Users className="h-4 w-4 text-[#648237]" />
            Provision New Staff Login
          </div>
          <span className="text-[11px] text-stone-500">
            Front Desk accounts see only their assigned hotel&apos;s data
          </span>
        </div>

        {requiresHotel && hotels.length === 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <span>
              Add at least one hotel property before creating Front Desk or
              Hotel Manager logins.
            </span>
            <Link
              href="/dashboard/hotels"
              className="font-bold text-[#536c2c] hover:underline"
            >
              Add Hotel &rarr;
            </Link>
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Staff Name"
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
          />
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="Staff Email"
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
          />
          <input
            type="password"
            required
            minLength={6}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="Temp Password"
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
          />
          <select
            value={form.role}
            onChange={(e) => {
              const nextRole = e.target.value as typeof form.role;
              setForm({
                ...form,
                role: nextRole,
                hotelId:
                  nextRole === "ORG_ADMIN"
                    ? ""
                    : form.hotelId || hotels[0]?.id || "",
              });
            }}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
          >
            <option value="FRONT_DESK">Front Desk (Single Hotel)</option>
            <option value="HOTEL_MANAGER">Hotel Manager (Single Hotel)</option>
            <option value="ORG_ADMIN">Org Admin (All Hotels)</option>
          </select>
          <select
            required={requiresHotel}
            disabled={!requiresHotel}
            value={requiresHotel ? form.hotelId : ""}
            onChange={(e) => setForm({ ...form, hotelId: e.target.value })}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d] disabled:bg-stone-100 disabled:text-stone-500"
          >
            {!requiresHotel ? (
              <option value="">All Hotels (Admin)</option>
            ) : (
              <>
                <option value="">Select Hotel *</option>
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.code})
                  </option>
                ))}
              </>
            )}
          </select>
        </div>

        <button
          type="submit"
          disabled={creating || (requiresHotel && hotels.length === 0)}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-50"
        >
          {creating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Create Login
        </button>
      </form>

      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="border-b border-stone-200 px-5 py-4 text-sm font-bold text-[#121312]">
          Active &amp; Provisioned Logins ({members.length})
        </div>
        <div className="divide-y divide-stone-100">
          {members.map((m) => {
            const isSelf = m.user.id === currentUserId;
            const isUnassignedStaff = m.role !== "ORG_ADMIN" && !m.hotel;
            return (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-[#121312]">{m.user.name}</p>
                    {!m.user.isActive && (
                      <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        DISABLED
                      </span>
                    )}
                    {isUnassignedStaff && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <AlertTriangle className="h-3 w-3" /> Unassigned
                      </span>
                    )}
                  </div>
                  <p className="text-stone-500">{m.user.email}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {m.role === "ORG_ADMIN" ? (
                    <span className="rounded-md bg-stone-100 px-2.5 py-1 font-semibold text-stone-700">
                      All Hotels
                    </span>
                  ) : (
                    <select
                      disabled={busyId === m.id}
                      value={m.hotel?.id || ""}
                      onChange={(e) =>
                        e.target.value &&
                        updateMember(m.id, { hotelId: e.target.value })
                      }
                      aria-label={`Assigned hotel for ${m.user.name}`}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold outline-none focus:border-[#7c9a4d] ${
                        isUnassignedStaff
                          ? "border-amber-400 bg-amber-50 text-amber-900"
                          : "border-stone-200 bg-[#fafaf8] text-stone-700"
                      }`}
                    >
                      {!m.hotel && <option value="">Assign Hotel *</option>}
                      {hotels.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} ({h.code})
                        </option>
                      ))}
                    </select>
                  )}

                  <span className="rounded-md bg-[#f2f6ea] px-2.5 py-1 font-bold text-[#536c2c]">
                    {m.role.replace("_", " ")}
                  </span>

                  {!isSelf && (
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() =>
                        updateMember(m.id, { isActive: !m.user.isActive })
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        m.user.isActive
                          ? "border-stone-200 text-[#5a5f58] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                          : "border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c] hover:bg-[#e5efd4]"
                      }`}
                    >
                      {m.user.isActive ? "Disable" : "Enable"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
