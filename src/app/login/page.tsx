"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { PhonePePinPad } from "@/components/PhonePePinInput";

type LoginStep = "email" | "pin" | "forgot-otp" | "forgot-new-pin";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<LoginStep>("email");
  const [useLegacyPassword, setUseLegacyPassword] = useState(false);
  const [showLegacyPassword, setShowLegacyPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPin, setNewPin] = useState("");
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  function handleContinueEmail(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Please enter a valid work email address.");
      return;
    }
    setError(null);
    setNotice(null);
    setEmail(trimmed);
    setStep("pin");
  }

  async function performSignIn(secret: string) {
    setError(null);
    setNotice(null);
    setLoading(true);

    const res = await signIn("credentials", {
      email: email.trim(),
      password: secret,
      redirect: false,
    });

    if (res?.error) {
      setLoading(false);
      setError(
        res.code === "RATE_LIMITED"
          ? "Too many failed login attempts. Please wait 15 minutes before trying again."
          : useLegacyPassword
            ? "Invalid email or password. Please try again."
            : "Invalid email or 4-digit PIN. Please try again."
      );
      return;
    }

    const session = await getSession();
    const target = session?.user?.isSuperAdmin
      ? "/superadmin"
      : session?.user?.role === "ORG_ADMIN"
        ? "/dashboard/reports"
        : "/dashboard";

    router.push(target);
    router.refresh();
  }

  function handleLegacySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    void performSignIn(password);
  }

  async function handleSendForgotOtp() {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          purpose: "FORGOT_PIN",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (typeof data.retryAfterSec === "number") {
          setResendCooldown(data.retryAfterSec);
        }
        throw new Error(data.error || "Could not send PIN reset OTP.");
      }
      setResendCooldown(Number(data.resendCooldownSec ?? 30));
      setOtpCode("");
      setResetToken(null);
      setStep("forgot-otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyForgotOtp() {
    if (!/^\d{4}$/.test(otpCode)) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          purpose: "FORGOT_PIN",
          otp: otpCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid OTP code.");
      }
      setResetToken(data.verificationToken);
      setNewPin("");
      setStep("forgot-new-pin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPin() {
    if (!/^\d{4}$/.test(newPin) || !resetToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          verificationToken: resetToken,
          newPin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not update PIN.");
      }
      setPassword("");
      setOtpCode("");
      setNewPin("");
      setResetToken(null);
      setUseLegacyPassword(false);
      setNotice("Your 4-digit PIN has been reset! Enter your new PIN to sign in.");
      setStep("pin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update PIN.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#fafaf8]">
      {/* Left Brand Panel */}
      <div className="hidden w-1/2 flex-col justify-between bg-[#121312] p-12 text-white lg:flex">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10">
            <Building2 className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">
            Duocore{" "}
            <span className="ml-0.5 font-script text-[1.14em] font-normal tracking-[0.03em] text-[#a8c673]">
              StayOS
            </span>
          </span>
        </Link>

        <div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Welcome back to{" "}
            <span className="font-serif font-normal italic text-[#a8c673]">
              calm
            </span>{" "}
            hotel operations.
          </h1>
          <p className="mt-4 max-w-md text-base text-stone-400">
            Sign in with your work email and 4-digit PIN to manage live room
            occupancy, tablet check-ins, GST checkouts, and consolidated reports.
          </p>
        </div>

        <p className="text-xs text-stone-500">
          Duocore StayOS • Production Multi-Tenant PMS
        </p>
      </div>

      {/* Right Login Card */}
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
          <Link
            href="/"
            className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-[#121312] lg:hidden"
          >
            <Building2 className="h-5 w-5 text-[#7c9a4d]" />
            <span>
              Duocore{" "}
              <span className="ml-0.5 font-script text-[1.14em] font-normal tracking-[0.03em] text-[#648237]">
                StayOS
              </span>
            </span>
          </Link>

          {notice && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#cde0ad] bg-[#f2f6ea] p-3 text-xs font-semibold text-[#536c2c]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {step === "email" ? (
            <>
              <div className="mb-7">
                <h2 className="text-2xl font-bold text-[#121312]">Sign in</h2>
                <p className="mt-1 text-sm text-[#5a5f58]">
                  Enter your work email to continue to your 4-digit PIN pad.
                </p>
              </div>

              {error && (
                <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleContinueEmail} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                    <input
                      type="email"
                      required
                      autoFocus
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@hotelgroup.com"
                      className="w-full rounded-xl border border-stone-300 py-2.5 pr-4 pl-10 text-sm text-[#121312] outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#121312] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800"
                >
                  Continue to PIN
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <p className="mt-6 text-center text-xs text-[#5a5f58]">
                New hotel group?{" "}
                <Link
                  href="/pricing"
                  className="font-semibold text-[#648237] hover:underline"
                >
                  Select a plan &amp; get started
                </Link>
              </p>
            </>
          ) : step === "forgot-otp" ? (
            <div>
              <PhonePePinPad
                value={otpCode}
                onChange={(next) => {
                  setOtpCode(next);
                  if (error) setError(null);
                }}
                onBack={() => {
                  setStep("pin");
                  setOtpCode("");
                  setError(null);
                }}
                onSubmit={handleVerifyForgotOtp}
                title="Verify Email OTP"
                subtitle={`4-digit code sent to ${email}`}
                submitting={loading}
                error={error}
                submitLabel="Verify OTP"
                backLabel="Back to Login"
              />

              <div className="mt-3 flex items-center justify-center text-xs text-[#5a5f58]">
                {resendCooldown > 0 ? (
                  <span>Resend OTP in {resendCooldown}s</span>
                ) : (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleSendForgotOtp()}
                    className="font-semibold text-[#648237] hover:underline disabled:opacity-50"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </div>
          ) : step === "forgot-new-pin" ? (
            <PhonePePinPad
              value={newPin}
              onChange={(next) => {
                setNewPin(next);
                if (error) setError(null);
              }}
              onBack={() => {
                setStep("pin");
                setNewPin("");
                setResetToken(null);
                setError(null);
              }}
              onSubmit={handleResetPin}
              title="Set New 4-Digit PIN"
              subtitle={email}
              submitting={loading}
              error={error}
              submitLabel="Save New PIN"
              backLabel="Cancel"
            />
          ) : !useLegacyPassword ? (
            <div>
              <PhonePePinPad
                value={password}
                onChange={(next) => {
                  setPassword(next);
                  if (error) setError(null);
                }}
                onBack={() => {
                  setStep("email");
                  setPassword("");
                  setError(null);
                  setNotice(null);
                }}
                onSubmit={() => {
                  if (/^\d{4}$/.test(password)) {
                    void performSignIn(password);
                  }
                }}
                title="Enter 4-Digit PIN"
                subtitle={email}
                submitting={loading}
                error={error}
                submitLabel="Sign In to StayOS"
                backLabel="Change Email"
              />

              <div className="mt-4 flex flex-col items-center gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSendForgotOtp()}
                  className="text-xs font-semibold text-[#648237] hover:underline disabled:opacity-50"
                >
                  Forgot 4-digit PIN? Reset via Email OTP
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setUseLegacyPassword(true);
                    setPassword("");
                    setError(null);
                  }}
                  className="text-[11px] font-medium text-[#5a5f58] hover:text-[#121312] hover:underline"
                >
                  Using an older 6+ character password? Sign in here
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setUseLegacyPassword(false);
                    setPassword("");
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-stone-600 transition hover:bg-stone-100 hover:text-[#121312]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to PIN pad
                </button>
                <span className="max-w-[180px] truncate text-[11px] text-stone-500">
                  {email}
                </span>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleLegacySubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                    <input
                      type={showLegacyPassword ? "text" : "password"}
                      required
                      autoFocus
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-stone-300 py-2.5 pr-10 pl-10 text-sm text-[#121312] outline-none focus:border-[#7c9a4d] focus:ring-2 focus:ring-[#7c9a4d]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLegacyPassword((p) => !p)}
                      aria-label={
                        showLegacyPassword ? "Hide password" : "Show password"
                      }
                      className="absolute top-2.5 right-2.5 rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                    >
                      {showLegacyPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#121312] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In to StayOS
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleSendForgotOtp()}
                className="w-full text-center text-xs font-semibold text-[#648237] hover:underline disabled:opacity-50"
              >
                Forgot password? Reset to a 4-digit PIN via Email OTP
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
