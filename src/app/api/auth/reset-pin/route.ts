import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { verifySignedOtpToken } from "@/lib/email-otp";
import { clearFailedLogins } from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";

const resetPinSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  verificationToken: z.string().min(10, "Email verification is required."),
  newPin: z
    .string()
    .regex(/^\d{4}$/, "New PIN must be a 4-digit number (0-9)."),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = resetPinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset request." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const tokenOk = verifySignedOtpToken({
      token: parsed.data.verificationToken,
      email,
      purpose: "FORGOT_PIN",
    });

    if (!tokenOk) {
      return NextResponse.json(
        { error: "OTP verification expired. Please verify your email again." },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "No active account found with this email." },
        { status: 404 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPin, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    clearFailedLogins(email);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Reset PIN error:", err);
    return NextResponse.json(
      { error: "Unable to reset PIN right now. Please try again." },
      { status: 500 }
    );
  }
}
