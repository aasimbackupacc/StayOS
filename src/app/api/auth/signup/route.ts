import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { validateCouponCode } from "@/lib/coupons";
import { verifySignedOtpToken } from "@/lib/email-otp";
import {
  BYPASS_RAZORPAY_CHECKOUT,
  applyDiscountPaise,
  calculatePlanTotalPaise,
  getPlanById,
  normalizeHotelCount,
} from "@/lib/plans";
import { slugify } from "@/lib/utils";

const signupSchema = z.object({
  planId: z.enum(["starter", "growth", "enterprise"], {
    message: "Please select a pricing plan before creating an account.",
  }),
  hotelCount: z.coerce
    .number()
    .int()
    .min(1, "Enter at least 1 hotel")
    .max(500, "Maximum 500 hotels per online checkout")
    .default(1),
  couponCode: z.string().trim().optional(),
  name: z.string().min(2, "Full name is required"),
  email: z.string().email("Valid email is required"),
  password: z
    .string()
    .regex(/^\d{4}$/, "PIN must be a 4-digit number (0-9)"),
  verificationToken: z
    .string()
    .min(10, "Please verify your email with the 4-digit OTP first."),
  organizationName: z.string().min(2, "Organization / Hotel Group name is required"),
  phone: z.string().optional(),
  firstHotelName: z.string().optional(),
  firstHotelCity: z.string().optional(),
  firstHotelState: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const plan = getPlanById(parsed.data.planId);
    if (!plan) {
      return NextResponse.json(
        { error: "A valid plan selection is required to create an account." },
        { status: 400 }
      );
    }
    const hotelCount = normalizeHotelCount(parsed.data.hotelCount);

    const rawCoupon = parsed.data.couponCode?.trim();
    const coupon = rawCoupon ? validateCouponCode(rawCoupon) : null;
    if (rawCoupon && !coupon) {
      return NextResponse.json(
        { error: "Invalid or expired coupon code." },
        { status: 400 }
      );
    }

    const { finalPaise } = applyDiscountPaise(
      calculatePlanTotalPaise(plan, hotelCount),
      coupon?.discountPercent ?? 0
    );
    const activateImmediately = BYPASS_RAZORPAY_CHECKOUT || finalPaise <= 0;

    const email = parsed.data.email.toLowerCase().trim();
    const tokenValid = verifySignedOtpToken({
      token: parsed.data.verificationToken,
      email,
      purpose: "SIGNUP",
    });
    if (!tokenValid) {
      return NextResponse.json(
        { error: "Email OTP verification expired. Please verify your email again." },
        { status: 401 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          include: { organization: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (existing) {
      const hasNonPendingOrg = existing.memberships.some(
        (m) => m.organization.subscriptionStatus !== "PAST_DUE"
      );
      const pendingAdminMembership = !hasNonPendingOrg
        ? existing.memberships.find(
            (m) =>
              m.role === "ORG_ADMIN" &&
              m.organization.subscriptionStatus === "PAST_DUE"
          )
        : undefined;

      if (!pendingAdminMembership) {
        return NextResponse.json(
          { error: "An account with this email already exists" },
          { status: 409 }
        );
      }

      const passwordMatches = await bcrypt.compare(
        parsed.data.password,
        existing.passwordHash
      );
      if (!passwordMatches) {
        return NextResponse.json(
          {
            error:
              "An account with this email is pending payment. Use the same password you set before, or log in to finish checkout.",
          },
          { status: 409 }
        );
      }

      const resumed = await prisma.$transaction(async (tx) => {
        const periodEnd = new Date();
        periodEnd.setDate(periodEnd.getDate() + plan.durationDays);

        const org = await tx.organization.update({
          where: { id: pendingAdminMembership.organizationId },
          data: {
            name: parsed.data.organizationName.trim(),
            phone: parsed.data.phone?.trim() || null,
            planType: plan.planType,
            razorpaySubscriptionId: `plan:${plan.id}${coupon ? `:coupon:${coupon.code}` : ""}`,
            billingCycle: plan.billingCycle,
            maxHotels: hotelCount,
            maxLogins: hotelCount,
            subscriptionStatus: activateImmediately ? "ACTIVE" : "PAST_DUE",
            currentPeriodEnd: activateImmediately ? periodEnd : null,
          },
        });

        await tx.user.update({
          where: { id: existing.id },
          data: {
            name: parsed.data.name.trim(),
            phone: parsed.data.phone?.trim() || existing.phone,
          },
        });

        return { org };
      });

      return NextResponse.json(
        {
          ok: true,
          resumedPending: true,
          organizationId: resumed.org.id,
          userId: existing.id,
          subscriptionStatus: resumed.org.subscriptionStatus,
        },
        { status: 200 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const baseSlug = slugify(parsed.data.organizationName) || "hotel-group";
    const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

    const result = await prisma.$transaction(async (tx) => {
      const periodEnd = new Date();
      periodEnd.setDate(periodEnd.getDate() + plan.durationDays);

      const org = await tx.organization.create({
        data: {
          name: parsed.data.organizationName.trim(),
          slug: uniqueSlug,
          billingEmail: email,
          phone: parsed.data.phone?.trim() || null,
          planType: plan.planType,
          razorpaySubscriptionId: `plan:${plan.id}${coupon ? `:coupon:${coupon.code}` : ""}`,
          billingCycle: plan.billingCycle,
          maxHotels: hotelCount,
          maxLogins: hotelCount,
          subscriptionStatus: activateImmediately ? "ACTIVE" : "PAST_DUE",
          currentPeriodEnd: activateImmediately ? periodEnd : null,
        },
      });

      const user = await tx.user.create({
        data: {
          name: parsed.data.name.trim(),
          email,
          passwordHash,
          phone: parsed.data.phone?.trim() || null,
        },
      });

      await tx.organizationMember.create({
        data: {
          organizationId: org.id,
          userId: user.id,
          role: "ORG_ADMIN",
          hotelId: null,
        },
      });

      if (parsed.data.firstHotelName?.trim()) {
        const hotel = await tx.hotel.create({
          data: {
            organizationId: org.id,
            name: parsed.data.firstHotelName.trim(),
            code: "HTL-01",
            city: parsed.data.firstHotelCity?.trim() || "Bengaluru",
            state: parsed.data.firstHotelState?.trim() || "Karnataka",
            gstRate: 12.0,
          },
        });

        await tx.room.createMany({
          data: [
            {
              hotelId: hotel.id,
              roomNumber: "101",
              floor: "1",
              roomType: "STANDARD",
              basePrice: 2200,
              maxOccupancy: 2,
              status: "AVAILABLE",
            },
            {
              hotelId: hotel.id,
              roomNumber: "102",
              floor: "1",
              roomType: "STANDARD",
              basePrice: 2200,
              maxOccupancy: 2,
              status: "AVAILABLE",
            },
            {
              hotelId: hotel.id,
              roomNumber: "201",
              floor: "2",
              roomType: "DELUXE",
              basePrice: 3400,
              maxOccupancy: 3,
              status: "AVAILABLE",
            },
            {
              hotelId: hotel.id,
              roomNumber: "301",
              floor: "3",
              roomType: "SUITE",
              basePrice: 5500,
              maxOccupancy: 4,
              status: "AVAILABLE",
            },
          ],
        });
      }

      return { orgId: org.id, userId: user.id };
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Signup failed" },
      { status: 500 }
    );
  }
}
