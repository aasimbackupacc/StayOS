import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyEmailOtp } from "@/lib/email-otp";

const verifyOtpSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  purpose: z.enum(["SIGNUP", "FORGOT_PIN"]),
  otp: z.string().regex(/^\d{4}$/, "Enter the 4-digit OTP code."),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid OTP payload." },
        { status: 400 }
      );
    }

    const result = await verifyEmailOtp({
      email: parsed.data.email,
      purpose: parsed.data.purpose,
      otp: parsed.data.otp,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      verificationToken: result.verificationToken,
    });
  } catch (err) {
    console.error("Verify OTP error:", err);
    return NextResponse.json(
      { error: "Unable to verify OTP right now. Please try again." },
      { status: 500 }
    );
  }
}
