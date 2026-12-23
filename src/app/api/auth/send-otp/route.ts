import { NextResponse } from "next/server";
import { z } from "zod";
import { createAndSendOtp } from "@/lib/email-otp";

const sendOtpSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  purpose: z.enum(["SIGNUP", "FORGOT_PIN"]),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = sendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email or purpose." },
        { status: 400 }
      );
    }

    const result = await createAndSendOtp({
      email: parsed.data.email,
      purpose: parsed.data.purpose,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, retryAfterSec: result.retryAfterSec },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      expiresInSec: result.expiresInSec,
      resendCooldownSec: result.resendCooldownSec,
    });
  } catch (err) {
    console.error("Send OTP error:", err);
    return NextResponse.json(
      { error: "Unable to send OTP right now. Please try again." },
      { status: 500 }
    );
  }
}
