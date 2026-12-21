"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  COUNTRY_CODES,
  formatPhoneWithCode,
  splitPhoneWithCode,
} from "@/lib/country-codes";
import { useRealtimeSync } from "@/lib/use-realtime-sync";
import { CustomSelect } from "@/components/CustomSelect";

type MemberItem = {
  id: string;
  role: "ORG_ADMIN" | "HOTEL_MANAGER" | "FRONT_DESK";
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    pin: string | null;
    isActive: boolean;
  };
  hotel: { id: string; name: string; code: string } | null;
};

type HotelItem = { id: string; name: string; code: string };

type OrgQuota = {
  maxLogins: number;
  maxHotels: number;
  subscriptionStatus: string;
} | null;

type BatchRow = {
  name: string;
  email: string;
  countryCode: string;
  phone: string;
  password: string;
};

const EMPTY_BATCH_ROWS = (): BatchRow[] => [
  { name: "", email: "", countryCode: "+91", phone: "", password: "" },
  { name: "", email: "", countryCode: "+91", phone: "", password: "" },
];

export function TeamClient({
  initialMembers,
  initialHotels,
  initialOrg,
}: {
  initialMembers: MemberItem[];
  initialHotels: HotelItem[];
  initialOrg: OrgQuota;
}) {
  const router = useRouter();
  const [members, setMembers] = useState<MemberItem[]>(initialMembers);
  const [hotels] = useState<HotelItem[]>(initialHotels);
  const [org, setOrg] = useState<OrgQuota>(initialOrg);
  const [mode, setMode] = useState<"single" | "batch">("single");
  const [hotelFilter, setHotelFilter] = useState<string>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldsUnlocked, setFieldsUnlocked] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [showEditPin, setShowEditPin] = useState(false);
  const [editUnlocked, setEditUnlocked] = useState(false);
  const [revealedPinIds, setRevealedPinIds] = useState<string[]>([]);

  const [form, setForm] = useState({
    name: "",
    email: "",
    countryCode: "+91",
    phone: "",
    password: "",
    hotelId: initialHotels[0]?.id || "",
  });

  const [batchHotelId, setBatchHotelId] = useState(initialHotels[0]?.id || "");
  const [batchRows, setBatchRows] = useState<BatchRow[]>(EMPTY_BATCH_ROWS);

  const [editingMember, setEditingMember] = useState<MemberItem | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    countryCode: "+91",
    phone: "",
    password: "",
    hotelId: "",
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
    setNotice(null);

    if (!form.hotelId) {
      setError("Please select a hotel for this Front Desk login.");
      return;
    }

    if (!/^\d{4}$/.test(form.password)) {
      setError("Please enter a 4-digit numeric PIN (0-9).");
      return;
    }

    setCreating(true);
    const res = await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "single",
        name: form.name,
        email: form.email,
        phone: formatPhoneWithCode(form.countryCode, form.phone),
        password: form.password,
        hotelId: form.hotelId,
      }),
    });
    const data = await res.json();
    setCreating(false);
    if (!res.ok) {
      setError(data.error || "Failed to add login");
      return;
    }

    const assignedHotel = hotels.find((h) => h.id === form.hotelId);
    setNotice(
      `Created Front Desk login for ${form.name.trim()}${
        assignedHotel ? ` (${assignedHotel.name})` : ""
      }.`
    );
    setForm((prev) => ({
      ...prev,
      name: "",
      email: "",
      phone: "",
      password: "",
    }));
    await reloadTeam();
  }

  async function createBatchMembers(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!batchHotelId) {
      setError("Please select a hotel.");
      return;
    }

    const nonEmptyRows = batchRows.filter(
      (r) =>
        r.name.trim() || r.email.trim() || r.phone.trim() || r.password.trim()
    );
    if (nonEmptyRows.length === 0) {
      setError("Enter at least one Front Desk login row.");
      return;
    }

    const invalidPinIndex = nonEmptyRows.findIndex(
      (r) => !/^\d{4}$/.test(r.password)
    );
    if (invalidPinIndex !== -1) {
      setError(
        `Row #${invalidPinIndex + 1}: Please enter a 4-digit numeric PIN (0-9).`
      );
      return;
    }

    setCreating(true);
    const res = await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "batch",
        hotelId: batchHotelId,
        members: nonEmptyRows.map((r) => ({
          name: r.name,
          email: r.email,
          phone: formatPhoneWithCode(r.countryCode, r.phone),
          password: r.password,
        })),
      }),
    });
    const data = await res.json();
    setCreating(false);
    if (!res.ok) {
      setError(data.error || "Failed to add logins");
      return;
    }

    setNotice(
      `Created ${data.createdCount} Front Desk login${
        data.createdCount > 1 ? "s" : ""
      } for ${data.hotelName}.`
    );
    setBatchRows(EMPTY_BATCH_ROWS());
    await reloadTeam();
  }

  async function updateMember(
    memberId: string,
    payload: {
      name?: string;
      phone?: string | null;
      password?: string;
      hotelId?: string;
      isActive?: boolean;
    }
  ) {
    setError(null);
    setNotice(null);
    setBusyId(memberId);
    const res = await fetch("/api/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, ...payload }),
    });
    const data = await res.json();
    setBusyId(null);
    if (!res.ok) {
      setError(data.error || "Failed to update Front Desk login");
      return false;
    }
    await reloadTeam();
    return true;
  }

  async function deleteMember(memberId: string) {
    setError(null);
    setNotice(null);
    setBusyId(memberId);
    const res = await fetch("/api/team", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId }),
    });
    const data = await res.json();
    setBusyId(null);
    if (!res.ok) {
      setError(data.error || "Failed to delete login");
      return;
    }
    setConfirmDeleteId(null);
    setNotice("Deleted Front Desk login.");
    await reloadTeam();
  }

  function openEditModal(m: MemberItem) {
    setError(null);
    setEditUnlocked(false);
    setShowEditPin(false);
    const splitPhone = splitPhoneWithCode(m.user.phone);
    setEditForm({
      name: m.user.name,
      countryCode: splitPhone.countryCode,
      phone: splitPhone.phone,
      password: "",
      hotelId: m.hotel?.id || hotels[0]?.id || "",
    });
    setEditingMember(m);
  }

  async function submitEditModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    if (editForm.password.trim() && !/^\d{4}$/.test(editForm.password.trim())) {
      setError("Front Desk PIN must be a 4-digit numeric PIN (0-9).");
      return;
    }
    const formattedPhone = formatPhoneWithCode(
      editForm.countryCode,
      editForm.phone
    );
    const ok = await updateMember(editingMember.id, {
      name: editForm.name.trim(),
      phone: formattedPhone || null,
      hotelId: editForm.hotelId,
      ...(editForm.password.trim()
        ? { password: editForm.password.trim() }
        : {}),
    });
    if (ok) {
      setNotice(`Updated login details for ${editForm.name.trim()}.`);
      setEditingMember(null);
    }
  }

  function updateBatchRow(index: number, field: keyof BatchRow, value: string) {
    setBatchRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  }

  const hotelLoginCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members) {
      if (m.hotel?.id) {
        map.set(m.hotel.id, (map.get(m.hotel.id) ?? 0) + 1);
      }
    }
    return map;
  }, [members]);

  const filteredMembers = useMemo(() => {
    if (hotelFilter === "ALL") return members;
    return members.filter((m) => m.hotel?.id === hotelFilter);
  }, [members, hotelFilter]);

  const batchFilledCount = batchRows.filter(
    (r) =>
      r.name.trim() || r.email.trim() || r.phone.trim() || r.password.trim()
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
            Front Desk Team &amp; Logins
          </h1>
          <p className="text-sm text-[#5a5f58]">
            Add multiple Front Desk logins for each hotel. Every login sees only
            its assigned hotel&apos;s data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-2.5 shadow-xs">
          <div className="text-xs">
            <span className="font-semibold text-stone-500">
              Front Desk Logins:{" "}
            </span>
            <span className="font-mono font-bold text-[#121312]">
              {members.length}
            </span>
          </div>
          {org && (
            <Link
              href="/dashboard/hotels"
              className="inline-flex items-center gap-1 rounded-lg bg-[#f2f6ea] px-3 py-1.5 text-xs font-bold text-[#536c2c] hover:bg-[#e5efd4]"
            >
              <Building2 className="h-3.5 w-3.5" />
              {hotels.length} / {org.maxHotels} Hotels
            </Link>
          )}
        </div>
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

      {/* Provision Front Desk Logins Card */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
            <Users className="h-4 w-4 text-[#648237]" />
            Provision Front Desk Logins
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
              Single Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("batch");
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                mode === "batch"
                  ? "bg-white text-[#536c2c] shadow-2xs"
                  : "text-[#5a5f58] hover:text-[#121312]"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Multiple Front Desks
            </button>
          </div>
        </div>

        {hotels.length === 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <span>
              Add at least one hotel property before creating Front Desk logins.
            </span>
            <Link
              href="/dashboard/hotels"
              className="font-bold text-[#536c2c] hover:underline"
            >
              Add Hotel &rarr;
            </Link>
          </div>
        )}

        {mode === "single" ? (
          <form onSubmit={createMember} autoComplete="off" className="mt-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <input
                required
                name="staff_provision_name"
                autoComplete="off"
                data-lpignore="true"
                data-form-type="other"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Staff Name (e.g., Front Desk 1)"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d] lg:col-span-2"
              />
              <input
                type="email"
                required
                name="staff_provision_email"
                autoComplete="off"
                data-lpignore="true"
                data-form-type="other"
                readOnly={!fieldsUnlocked}
                onPointerDown={() => setFieldsUnlocked(true)}
                onFocus={() => setFieldsUnlocked(true)}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Staff Email"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d] lg:col-span-2"
              />
              <div className="flex overflow-hidden rounded-lg border border-stone-300 bg-white focus-within:border-[#7c9a4d] lg:col-span-4">
                <CustomSelect
                  variant="embedded"
                  ariaLabel="Country code"
                  value={form.countryCode}
                  onChange={(code) => setForm({ ...form, countryCode: code })}
                  className="w-[118px] shrink-0 border-r border-stone-200"
                  options={COUNTRY_CODES.map((c) => ({
                    value: c.code,
                    label: c.label,
                  }))}
                />
                <input
                  type="tel"
                  required
                  minLength={7}
                  name="staff_provision_phone"
                  autoComplete="off"
                  data-lpignore="true"
                  data-form-type="other"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="98765 43210"
                  className="w-full min-w-0 bg-white px-3 py-2 text-sm outline-none"
                />
              </div>
              <div className="relative lg:col-span-2">
                <input
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="\d{4}"
                  minLength={4}
                  maxLength={4}
                  required
                  name="staff_provision_pin"
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-form-type="other"
                  readOnly={!fieldsUnlocked}
                  onPointerDown={() => setFieldsUnlocked(true)}
                  onFocus={() => setFieldsUnlocked(true)}
                  value={form.password}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      password: e.target.value.replace(/\D/g, "").slice(0, 4),
                    })
                  }
                  placeholder="4-digit PIN"
                  className="w-full rounded-lg border border-stone-300 py-2 pr-9 pl-3 font-mono text-sm tracking-widest outline-none focus:border-[#7c9a4d]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setFieldsUnlocked(true);
                    setShowPin((prev) => !prev);
                  }}
                  aria-label={showPin ? "Hide PIN" : "Show PIN"}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                >
                  {showPin ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <CustomSelect
                value={form.hotelId}
                onChange={(nextHotelId) =>
                  setForm({ ...form, hotelId: nextHotelId })
                }
                placeholder="Select Hotel *"
                size="lg"
                className="w-full lg:col-span-2"
                ariaLabel="Assign hotel"
                options={[
                  { value: "", label: "Select Hotel *" },
                  ...hotels.map((h) => ({
                    value: h.id,
                    label: `${h.name} (${hotelLoginCounts.get(h.id) ?? 0} logins)`,
                  })),
                ]}
              />
            </div>

            <button
              type="submit"
              disabled={creating || hotels.length === 0}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-50"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Create Front Desk Login
            </button>
          </form>
        ) : (
          <form
            onSubmit={createBatchMembers}
            autoComplete="off"
            className="mt-4 space-y-4"
          >
            <div className="rounded-xl border border-stone-200 bg-[#fafaf8] p-4">
              <label className="mb-1 block text-xs font-semibold text-[#5a5f58]">
                Target Hotel (Front Desk Logins) *
              </label>
              <CustomSelect
                value={batchHotelId}
                onChange={setBatchHotelId}
                size="lg"
                className="w-full max-w-md"
                placeholder="No hotels yet"
                ariaLabel="Target hotel for batch logins"
                options={hotels.map((h) => ({
                  value: h.id,
                  label: `${h.name} (${hotelLoginCounts.get(h.id) ?? 0} existing logins)`,
                }))}
              />
            </div>

            <div className="space-y-2.5">
              {batchRows.map((row, index) => (
                <div
                  key={index}
                  className="grid items-center gap-2.5 sm:grid-cols-2 lg:grid-cols-[28px_minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.9fr)_minmax(0,1.1fr)]"
                >
                  <span className="font-mono text-xs font-bold text-stone-400">
                    #{index + 1}
                  </span>
                  <input
                    value={row.name}
                    onChange={(e) =>
                      updateBatchRow(index, "name", e.target.value)
                    }
                    placeholder={`Name (e.g., Desk ${index + 1} / Shift)`}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                  />
                  <input
                    type="email"
                    name={`batch_email_${index}`}
                    autoComplete="off"
                    data-lpignore="true"
                    data-form-type="other"
                    readOnly={!fieldsUnlocked}
                    onPointerDown={() => setFieldsUnlocked(true)}
                    onFocus={() => setFieldsUnlocked(true)}
                    value={row.email}
                    onChange={(e) =>
                      updateBatchRow(index, "email", e.target.value)
                    }
                    placeholder="Email address"
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                  />
                  <div className="flex overflow-hidden rounded-lg border border-stone-300 bg-white focus-within:border-[#7c9a4d]">
                    <CustomSelect
                      variant="embedded"
                      ariaLabel={`Country code for row ${index + 1}`}
                      value={row.countryCode}
                      onChange={(code) =>
                        updateBatchRow(index, "countryCode", code)
                      }
                      className="w-[106px] shrink-0 border-r border-stone-200"
                      options={COUNTRY_CODES.map((c) => ({
                        value: c.code,
                        label: c.label,
                      }))}
                    />
                    <input
                      type="tel"
                      name={`batch_phone_${index}`}
                      autoComplete="off"
                      data-lpignore="true"
                      data-form-type="other"
                      value={row.phone}
                      onChange={(e) =>
                        updateBatchRow(index, "phone", e.target.value)
                      }
                      placeholder="98765 43210"
                      className="w-full min-w-0 bg-white px-3 py-2 text-sm outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="\d{4}"
                      minLength={4}
                      maxLength={4}
                      name={`batch_pin_${index}`}
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-form-type="other"
                      readOnly={!fieldsUnlocked}
                      onPointerDown={() => setFieldsUnlocked(true)}
                      onFocus={() => setFieldsUnlocked(true)}
                      value={row.password}
                      onChange={(e) =>
                        updateBatchRow(
                          index,
                          "password",
                          e.target.value.replace(/\D/g, "").slice(0, 4)
                        )
                      }
                      placeholder="4-digit PIN"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm tracking-widest outline-none focus:border-[#7c9a4d]"
                    />
                    {batchRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setBatchRows((prev) =>
                            prev.filter((_, i) => i !== index)
                          )
                        }
                        aria-label="Remove row"
                        className="rounded-lg p-2 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={batchRows.length >= 20}
                onClick={() =>
                  setBatchRows((prev) => [
                    ...prev,
                    {
                      name: "",
                      email: "",
                      countryCode: "+91",
                      phone: "",
                      password: "",
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#121312] hover:bg-stone-50 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add Another Row
              </button>

              <button
                type="submit"
                disabled={creating || !hotels.length || batchFilledCount === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                Create {batchFilledCount || 0} Login
                {batchFilledCount === 1 ? "" : "s"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Hotel Filter Dropdown + Front Desk Logins List */}
      <div className="rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
          <div className="text-sm font-bold text-[#121312]">
            Front Desk Logins ({filteredMembers.length})
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="team-hotel-filter"
              className="text-xs font-semibold text-[#5a5f58]"
            >
              Filter by Hotel:
            </label>
            <CustomSelect
              id="team-hotel-filter"
              value={hotelFilter}
              onChange={(nextId) => {
                setHotelFilter(nextId);
                if (nextId !== "ALL") {
                  setForm((prev) => ({ ...prev, hotelId: nextId }));
                  setBatchHotelId(nextId);
                }
              }}
              size="sm"
              className="min-w-48"
              ariaLabel="Filter team logins by hotel"
              options={[
                { value: "ALL", label: `All Hotels (${members.length})` },
                ...hotels.map((h) => ({
                  value: h.id,
                  label: `${h.name} (${hotelLoginCounts.get(h.id) ?? 0})`,
                })),
              ]}
            />
          </div>
        </div>

        {filteredMembers.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#5a5f58]">
            No Front Desk logins added yet. Use the form above to add Front Desk
            logins for your hotels.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-[#fafaf8] text-[11px] font-bold uppercase tracking-wider text-[#5a5f58]">
                <tr>
                  <th className="w-12 px-5 py-3">#</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Phone Number</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">PIN</th>
                  <th className="px-4 py-3">Assigned Hotel</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredMembers.map((m, idx) => {
                  const isUnassignedStaff = !m.hotel;
                  const busy = busyId === m.id;
                  return (
                    <tr
                      key={m.id}
                      className="transition hover:bg-[#fafaf8]/80"
                    >
                      <td className="px-5 py-3.5 font-mono text-stone-400">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-[#121312]">
                        {m.user.name}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-stone-600">
                        {m.user.phone || "—"}
                      </td>
                      <td className="px-4 py-3.5 text-stone-600">
                        {m.user.email}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono tracking-widest text-stone-700">
                            {revealedPinIds.includes(m.id)
                              ? m.user.pin || "—"
                              : "••••"}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedPinIds((prev) =>
                                prev.includes(m.id)
                                  ? prev.filter((id) => id !== m.id)
                                  : [...prev, m.id]
                              )
                            }
                            aria-label={
                              revealedPinIds.includes(m.id)
                                ? `Hide PIN for ${m.user.name}`
                                : `Show PIN for ${m.user.name}`
                            }
                            className="rounded p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                          >
                            {revealedPinIds.includes(m.id) ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {isUnassignedStaff ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                            <AlertTriangle className="h-3 w-3" /> Unassigned
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md border border-stone-200 bg-[#fafaf8] px-2.5 py-1 font-semibold text-[#121312]">
                            {m.hotel?.name}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {m.user.isActive ? (
                          <span className="inline-flex rounded-md bg-[#f2f6ea] px-2.5 py-1 text-[11px] font-bold text-[#536c2c]">
                            ACTIVE
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700">
                            DISABLED
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditModal(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#121312] hover:bg-stone-50 disabled:opacity-50"
                          >
                            <Edit3 className="h-3 w-3 text-[#648237]" />
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              updateMember(m.id, { isActive: !m.user.isActive })
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              m.user.isActive
                                ? "border-stone-200 text-[#5a5f58] hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700"
                                : "border-[#cde0ad] bg-[#f2f6ea] text-[#536c2c] hover:bg-[#e5efd4]"
                            }`}
                          >
                            {m.user.isActive ? "Disable" : "Enable"}
                          </button>

                          {confirmDeleteId === m.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => deleteMember(m.id)}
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
                              onClick={() => setConfirmDeleteId(m.id)}
                              aria-label={`Delete ${m.user.name}`}
                              className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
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

      {/* Edit Front Desk Login Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => busyId !== editingMember.id && setEditingMember(null)}
        >
          <div
            className="max-h-[92svh] w-full max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-4 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#121312]">
                  Edit Front Desk — {editingMember.user.name}
                </h3>
                <p className="text-xs text-[#5a5f58]">
                  {editingMember.user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitEditModal} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5a5f58]">
                  Staff Name
                </label>
                <input
                  required
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5a5f58]">
                  Phone Number
                </label>
                <div className="flex overflow-hidden rounded-lg border border-stone-300 bg-white focus-within:border-[#7c9a4d]">
                  <CustomSelect
                    variant="embedded"
                    ariaLabel="Edit country code"
                    value={editForm.countryCode}
                    onChange={(code) =>
                      setEditForm({ ...editForm, countryCode: code })
                    }
                    className="w-[126px] shrink-0 border-r border-stone-200"
                    options={COUNTRY_CODES.map((c) => ({
                      value: c.code,
                      label: c.label,
                    }))}
                  />
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) =>
                      setEditForm({ ...editForm, phone: e.target.value })
                    }
                    placeholder="98765 43210"
                    className="w-full min-w-0 bg-white px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5a5f58]">
                  Assigned Hotel
                </label>
                <CustomSelect
                  value={editForm.hotelId}
                  onChange={(nextId) =>
                    setEditForm({ ...editForm, hotelId: nextId })
                  }
                  placeholder="Select Hotel *"
                  size="lg"
                  className="w-full"
                  ariaLabel="Assigned Hotel"
                  options={[
                    { value: "", label: "Select Hotel *" },
                    ...hotels.map((h) => ({ value: h.id, label: h.name })),
                  ]}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5a5f58]">
                  Reset 4-Digit PIN (Optional)
                </label>
                <div className="relative">
                  <input
                    type={showEditPin ? "text" : "password"}
                    inputMode="numeric"
                    minLength={4}
                    maxLength={4}
                    name="edit_staff_pin"
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-form-type="other"
                    readOnly={!editUnlocked}
                    onPointerDown={() => setEditUnlocked(true)}
                    onFocus={() => setEditUnlocked(true)}
                    value={editForm.password}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        password: e.target.value.replace(/\D/g, "").slice(0, 4),
                      })
                    }
                    placeholder="Leave blank to keep current PIN"
                    className="w-full rounded-lg border border-stone-300 py-2 pr-9 pl-3 font-mono text-sm tracking-widest outline-none focus:border-[#7c9a4d]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setEditUnlocked(true);
                      setShowEditPin((prev) => !prev);
                    }}
                    aria-label={showEditPin ? "Hide PIN" : "Show PIN"}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  >
                    {showEditPin ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-[#5a5f58] hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === editingMember.id}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c9a4d] px-4 py-2 text-xs font-bold text-white hover:bg-[#648237] disabled:opacity-60"
                >
                  {busyId === editingMember.id && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
