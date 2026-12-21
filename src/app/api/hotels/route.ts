import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildHotelQuotaInfo } from "@/lib/plans";
import { publishOrgEvent } from "@/lib/realtime";

const createHotelSchema = z.object({
  name: z.string().trim().min(2),
  code: z.string().trim().min(2).max(16).optional(),
  city: z.string().trim().min(1).optional(),
  state: z.string().trim().min(1).optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  gstin: z.string().optional(),
  gstRate: z.number().min(0).max(28).default(12),
  logoDataUrl: z.string().max(1_500_000).nullable().optional(),
});

export async function GET() {
  try {
    const ctx = await getRequiredSessionContext();
    const hotelWhere = getScopedHotelFilter(ctx);

    const [hotels, org] = await Promise.all([
      prisma.hotel.findMany({
        where: hotelWhere,
        include: {
          _count: {
            select: { rooms: true, bookings: true },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      ctx.role === "ORG_ADMIN"
        ? prisma.organization.findUnique({
            where: { id: ctx.organizationId },
            select: {
              maxHotels: true,
              maxLogins: true,
              subscriptionStatus: true,
              razorpaySubscriptionId: true,
            },
          })
        : Promise.resolve(null),
    ]);

    return NextResponse.json({
      hotels: hotels.map((h) => ({
        ...h,
        logoDataUrl: h.address?.startsWith("data:image/") ? h.address : null,
      })),
      quota: org ? buildHotelQuotaInfo(org) : null,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to fetch hotels"
    );
    return NextResponse.json({ error }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = createHotelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid hotel data" },
        { status: 400 }
      );
    }

    if (
      parsed.data.logoDataUrl &&
      !parsed.data.logoDataUrl.startsWith("data:image/")
    ) {
      return NextResponse.json(
        { error: "Invalid logo image format" },
        { status: 400 }
      );
    }

    const [org, existingHotels] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: ctx.organizationId },
        select: { maxHotels: true, subscriptionStatus: true },
      }),
      prisma.hotel.findMany({
        where: { organizationId: ctx.organizationId },
        select: { code: true },
      }),
    ]);

    const currentCount = existingHotels.length;

    if (
      org &&
      (org.subscriptionStatus === "PAST_DUE" ||
        org.subscriptionStatus === "CANCELLED")
    ) {
      return NextResponse.json(
        {
          error:
            "Complete your selected plan payment via Razorpay before adding hotels.",
        },
        { status: 403 }
      );
    }

    if (org && currentCount >= org.maxHotels) {
      return NextResponse.json(
        {
          error: `Hotel limit reached (${currentCount}/${org.maxHotels}). Click "Buy More Logins" right here to add 1 or more logins.`,
          code: "HOTEL_QUOTA_REACHED",
          currentCount,
          maxHotels: org.maxHotels,
        },
        { status: 403 }
      );
    }

    const existingCodes = new Set(existingHotels.map((h) => h.code));
    let resolvedCode = parsed.data.code?.trim().toUpperCase();
    if (!resolvedCode) {
      const prefix =
        parsed.data.name
          .replace(/[^a-zA-Z0-9]/g, "")
          .slice(0, 3)
          .toUpperCase() || "HTL";
      let index = currentCount + 1;
      resolvedCode = `${prefix}-${String(index).padStart(2, "0")}`;
      while (existingCodes.has(resolvedCode)) {
        index += 1;
        resolvedCode = `${prefix}-${String(index).padStart(2, "0")}`;
      }
    }

    const hotel = await prisma.hotel.create({
      data: {
        organizationId: ctx.organizationId,
        name: parsed.data.name.trim(),
        code: resolvedCode,
        city: parsed.data.city?.trim() || "-",
        state: parsed.data.state?.trim() || "-",
        address: parsed.data.logoDataUrl
          ? parsed.data.logoDataUrl
          : parsed.data.address?.trim() || null,
        phone: parsed.data.phone?.trim() || null,
        gstin: parsed.data.gstin?.trim() || null,
        gstRate: parsed.data.gstRate,
      },
    });

    publishOrgEvent(ctx.organizationId, hotel.id, "hotel:created");

    return NextResponse.json(
      {
        hotel: {
          ...hotel,
          logoDataUrl: hotel.address?.startsWith("data:image/")
            ? hotel.address
            : null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to create hotel"
    );
    return NextResponse.json({ error }, { status });
  }
}
