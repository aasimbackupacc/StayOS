"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Save,
  UserCog,
} from "lucide-react";
import {
  COUNTRY_CODES,
  formatPhoneWithCode,
  splitPhoneWithCode,
} from "@/lib/country-codes";
import { HotelLogoPicker } from "@/components/HotelLogoPicker";
import { CustomSelect } from "@/components/CustomSelect";

type ProfileData = {
  name: string;
  email: string;
  phone: string;
  organizationName: string;
  organizationPhone: string;
  gstin: string;
  logoDataUrl: string | null;
};

export function AdminProfileClient({
  initialProfile,
}: {
  initialProfile: ProfileData;
}) {
  const router = useRouter();
  const initialAdminPhone = splitPhoneWithCode(initialProfile.phone);
  const initialOrgPhone = splitPhoneWithCode(initialProfile.organizationPhone);

  const [form, setForm] = useState({
    name: initialProfile.name,
    email: initialProfile.email,
    countryCode: initialAdminPhone.countryCode,
    phone: initialAdminPhone.phone,
    organizationName: initialProfile.organizationName,
    orgCountryCode: initialOrgPhone.countryCode,
    organizationPhone: initialOrgPhone.phone,
    gstin: initialProfile.gstin,
    logoDataUrl: initialProfile.logoDataUrl,
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [pwUnlocked, setPwUnlocked] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const newPw = form.newPassword.trim();
    if (newPw) {
      if (newPw.length < 4) {
        setError("New admin password must be at least 4 characters (4-digit PIN allowed).");
        return;
      }
      if (newPw !== form.confirmPassword.trim()) {
        setError("New password and confirmation do not match.");
        return;
      }
      if (!form.currentPassword) {
        setError("Enter your current password to change it.");
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: formatPhoneWithCode(form.countryCode, form.phone),
          organizationName: form.organizationName.trim(),
          organizationPhone: formatPhoneWithCode(
            form.orgCountryCode,
            form.organizationPhone
          ),
          gstin: form.gstin.trim().toUpperCase(),
          logoDataUrl: form.logoDataUrl,
          ...(newPw
            ? {
                currentPassword: form.currentPassword,
                newPassword: newPw,
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update admin profile.");
        return;
      }

      setForm((prev) => ({
        ...prev,
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      }));
      setNotice(
        newPw
          ? "Admin profile & password updated successfully."
          : "Admin profile updated successfully."
      );
      router.refresh();
    } catch {
      setError("Network error while saving profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#121312]">
          Admin Profile &amp; Organization
        </h1>
        <p className="text-sm text-[#5a5f58]">
          Update your Organization Admin contact details, login password, and
          company information.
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

      <form onSubmit={handleSubmit} autoComplete="off" className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Admin Personal Details */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
              <UserCog className="h-4 w-4 text-[#648237]" />
              Admin Details
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Full Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Admin full name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="admin@company.com"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Admin Phone Number
                </label>
                <div className="flex overflow-hidden rounded-lg border border-stone-300 bg-white focus-within:border-[#7c9a4d]">
                  <CustomSelect
                    variant="embedded"
                    ariaLabel="Admin phone country code"
                    value={form.countryCode}
                    onChange={(v) => setForm({ ...form, countryCode: v })}
                    className="w-[126px] shrink-0 border-r border-stone-200"
                    options={COUNTRY_CODES.map((c) => ({
                      value: c.code,
                      label: c.label,
                    }))}
                  />
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    placeholder="98765 43210"
                    className="w-full min-w-0 bg-white px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Organization Details */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
              <Building2 className="h-4 w-4 text-[#648237]" />
              Organization Details
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Organization / Hotel Group Name *
                </label>
                <input
                  required
                  value={form.organizationName}
                  onChange={(e) =>
                    setForm({ ...form, organizationName: e.target.value })
                  }
                  placeholder="e.g., Paradise Hospitality"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Organization Contact Phone
                </label>
                <div className="flex overflow-hidden rounded-lg border border-stone-300 bg-white focus-within:border-[#7c9a4d]">
                  <CustomSelect
                    variant="embedded"
                    ariaLabel="Organization phone country code"
                    value={form.orgCountryCode}
                    onChange={(v) => setForm({ ...form, orgCountryCode: v })}
                    className="w-[126px] shrink-0 border-r border-stone-200"
                    options={COUNTRY_CODES.map((c) => ({
                      value: c.code,
                      label: c.label,
                    }))}
                  />
                  <input
                    type="tel"
                    value={form.organizationPhone}
                    onChange={(e) =>
                      setForm({ ...form, organizationPhone: e.target.value })
                    }
                    placeholder="98765 43210"
                    className="w-full min-w-0 bg-white px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Company GSTIN (Optional)
                </label>
                <input
                  value={form.gstin}
                  onChange={(e) =>
                    setForm({ ...form, gstin: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g., 27AABCU9603R1ZM"
                  maxLength={20}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm uppercase outline-none focus:border-[#7c9a4d]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                  Organization Logo (Optional)
                </label>
                <HotelLogoPicker
                  value={form.logoDataUrl}
                  onChange={(logoDataUrl) =>
                    setForm((prev) => ({ ...prev, logoDataUrl }))
                  }
                  emptyLabel="Upload Organization Logo (with preview & crop)"
                  previewSubtitle="Cropped preview will appear in your sidebar & console"
                  alt="Organization logo preview"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Security / Change Admin Password */}
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#121312]">
              <Lock className="h-4 w-4 text-[#648237]" />
              Change Admin Password (Optional)
            </div>
            <span className="text-[11px] text-[#5a5f58]">
              Leave blank to keep your existing password
            </span>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                Current Password
              </label>
              <div className="relative">
                <input
                  type={showCurrentPw ? "text" : "password"}
                  name="admin_current_pw"
                  autoComplete="off"
                  data-lpignore="true"
                  data-form-type="other"
                  readOnly={!pwUnlocked}
                  onPointerDown={() => setPwUnlocked(true)}
                  onFocus={() => setPwUnlocked(true)}
                  value={form.currentPassword}
                  onChange={(e) =>
                    setForm({ ...form, currentPassword: e.target.value })
                  }
                  placeholder="Current password"
                  className="w-full rounded-lg border border-stone-300 py-2 pr-9 pl-3 text-sm outline-none focus:border-[#7c9a4d]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPwUnlocked(true);
                    setShowCurrentPw((p) => !p);
                  }}
                  aria-label="Toggle current password visibility"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-700"
                >
                  {showCurrentPw ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                New Password / PIN (min 4 chars)
              </label>
              <div className="relative">
                <input
                  type={showNewPw ? "text" : "password"}
                  name="admin_new_pw"
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-form-type="other"
                  readOnly={!pwUnlocked}
                  onPointerDown={() => setPwUnlocked(true)}
                  onFocus={() => setPwUnlocked(true)}
                  value={form.newPassword}
                  onChange={(e) =>
                    setForm({ ...form, newPassword: e.target.value })
                  }
                  placeholder="New password"
                  className="w-full rounded-lg border border-stone-300 py-2 pr-9 pl-3 text-sm outline-none focus:border-[#7c9a4d]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPwUnlocked(true);
                    setShowNewPw((p) => !p);
                  }}
                  aria-label="Toggle new password visibility"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-700"
                >
                  {showNewPw ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#5a5f58]">
                Confirm New Password
              </label>
              <input
                type={showNewPw ? "text" : "password"}
                name="admin_confirm_pw"
                autoComplete="new-password"
                data-lpignore="true"
                data-form-type="other"
                readOnly={!pwUnlocked}
                onPointerDown={() => setPwUnlocked(true)}
                onFocus={() => setPwUnlocked(true)}
                value={form.confirmPassword}
                onChange={(e) =>
                  setForm({ ...form, confirmPassword: e.target.value })
                }
                placeholder="Confirm new password"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#7c9a4d]"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7c9a4d] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#648237] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Admin Profile
          </button>
        </div>
      </form>
    </div>
  );
}
