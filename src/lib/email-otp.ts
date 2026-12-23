import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

export type OtpPurpose = "SIGNUP" | "FORGOT_PIN";

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_RESEND_COOLDOWN_SEC = 30;
export const OTP_HOURLY_LIMIT = 6;
export const OTP_MAX_ATTEMPTS = 5;
const VERIFICATION_TOKEN_TTL_MS = 15 * 60 * 1000;

function getOtpSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "duocore-stayos-otp-fallback-secret"
  );
}

function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

function hashOtp(email: string, purpose: OtpPurpose, otp: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${normalizeEmail(email)}:${purpose}:${otp}`)
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(1000, 10000));
}

export function signVerifiedOtpToken(
  email: string,
  purpose: OtpPurpose
): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: normalizeEmail(email),
      purpose,
      exp: Date.now() + VERIFICATION_TOKEN_TTL_MS,
    }),
    "utf8"
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", getOtpSecret())
    .update(`verified:${payload}`)
    .digest("hex");

  return `${payload}.${sig}`;
}

export function verifySignedOtpToken({
  token,
  email,
  purpose,
}: {
  token: string;
  email: string;
  purpose: OtpPurpose;
}): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac("sha256", getOtpSecret())
    .update(`verified:${payload}`)
    .digest("hex");

  if (!safeEqualHex(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { email?: string; purpose?: string; exp?: number };

    return (
      parsed.email === normalizeEmail(email) &&
      parsed.purpose === purpose &&
      typeof parsed.exp === "number" &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

async function sendOtpEmail({
  to,
  otp,
  purpose,
}: {
  to: string;
  otp: string;
  purpose: OtpPurpose;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Email OTP service is not configured (missing RESEND_API_KEY).");
  }

  const from =
    process.env.EMAIL_FROM?.trim() ||
    "Duocore StayOS <no-reply@duocoresoftware.com>";

  const isSignup = purpose === "SIGNUP";
  const subject = isSignup
    ? `${otp} is your Duocore StayOS signup verification code`
    : `${otp} is your Duocore StayOS PIN reset code`;

  const heading = isSignup
    ? "Verify your email address"
    : "Reset your 4-digit StayOS PIN";

  const intro = isSignup
    ? "Use this 4-digit verification code to complete your Duocore StayOS organization signup:"
    : "Use this 4-digit verification code to reset your Duocore StayOS login PIN:";

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#fafaf8;font-family:Inter,Arial,sans-serif;color:#121312;">
    <div style="max-width:460px;margin:0 auto;background:#ffffff;border:1px solid #e5e5e0;border-radius:16px;padding:28px;">
      <p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#536c2c;">
        Duocore StayOS
      </p>
      <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;color:#121312;">
        ${heading}
      </h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#5a5f58;">
        ${intro}
      </p>
      <div style="margin:0 0 20px;padding:16px;border-radius:12px;background:#f2f6ea;border:1px solid #cde0ad;text-align:center;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#121312;">
          ${otp}
        </span>
      </div>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#5a5f58;">
        This code expires in <strong>${OTP_EXPIRY_MINUTES} minutes</strong>. If you did not request this, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>`;

  const text = `${heading}\n\nYour 4-digit verification code: ${otp}\n\nThis code expires in ${OTP_EXPIRY_MINUTES} minutes.`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error("Resend OTP send failed:", res.status, errBody);
    throw new Error("Could not send verification email. Please try again.");
  }
}

export async function createAndSendOtp({
  email: rawEmail,
  purpose,
}: {
  email: string;
  purpose: OtpPurpose;
}): Promise<
  | { ok: true; expiresInSec: number; resendCooldownSec: number }
  | { ok: false; status: number; error: string; retryAfterSec?: number }
> {
  const email = normalizeEmail(rawEmail);

  if (purpose === "SIGNUP") {
    const existing = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          include: { organization: { select: { subscriptionStatus: true } } },
        },
      },
    });
    if (
      existing &&
      existing.memberships.some(
        (m) => m.organization.subscriptionStatus !== "PAST_DUE"
      )
    ) {
      return {
        ok: false,
        status: 409,
        error: "An account with this email already exists. Please sign in instead.",
      };
    }
  } else {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
      return {
        ok: false,
        status: 404,
        error: "No active StayOS account found with this email.",
      };
    }
  }

  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

  const recentOtps = await prisma.emailOtp.findMany({
    where: {
      email,
      purpose,
      createdAt: { gte: oneHourAgo },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true },
  });

  if (recentOtps[0]) {
    const elapsedSec = Math.floor(
      (now.getTime() - recentOtps[0].createdAt.getTime()) / 1000
    );
    if (elapsedSec < OTP_RESEND_COOLDOWN_SEC) {
      const waitSec = OTP_RESEND_COOLDOWN_SEC - elapsedSec;
      return {
        ok: false,
        status: 429,
        error: `Please wait ${waitSec}s before requesting another OTP.`,
        retryAfterSec: waitSec,
      };
    }
  }

  if (recentOtps.length >= OTP_HOURLY_LIMIT) {
    return {
      ok: false,
      status: 429,
      error: "Too many OTP requests for this email. Please try again later.",
    };
  }

  const otp = generateOtpCode();
  const record = await prisma.emailOtp.create({
    data: {
      email,
      purpose,
      otpHash: hashOtp(email, purpose, otp),
      expiresAt: new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000),
    },
    select: { id: true },
  });

  try {
    await sendOtpEmail({ to: email, otp, purpose });
  } catch (err) {
    await prisma.emailOtp.delete({ where: { id: record.id } }).catch(() => {});
    return {
      ok: false,
      status: 502,
      error:
        err instanceof Error
          ? err.message
          : "Failed to send OTP email. Please try again.",
    };
  }

  return {
    ok: true,
    expiresInSec: OTP_EXPIRY_MINUTES * 60,
    resendCooldownSec: OTP_RESEND_COOLDOWN_SEC,
  };
}

export async function verifyEmailOtp({
  email: rawEmail,
  purpose,
  otp,
}: {
  email: string;
  purpose: OtpPurpose;
  otp: string;
}): Promise<
  | { ok: true; verificationToken: string }
  | { ok: false; status: number; error: string }
> {
  const email = normalizeEmail(rawEmail);
  const record = await prisma.emailOtp.findFirst({
    where: {
      email,
      purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return {
      ok: false,
      status: 400,
      error: "No active OTP found. Please request a new verification code.",
    };
  }

  if (record.expiresAt.getTime() < Date.now()) {
    return {
      ok: false,
      status: 400,
      error: "OTP has expired. Please request a new code.",
    };
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      error: "Too many wrong attempts. Please request a new OTP code.",
    };
  }

  const candidateHash = hashOtp(email, purpose, otp);
  if (!safeEqualHex(candidateHash, record.otpHash)) {
    await prisma.emailOtp.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (record.attempts + 1));
    return {
      ok: false,
      status: 400,
      error:
        remaining > 0
          ? `Invalid OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many wrong attempts. Please request a new OTP code.",
    };
  }

  await prisma.emailOtp.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });

  return {
    ok: true,
    verificationToken: signVerifiedOtpToken(email, purpose),
  };
}
