import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

const createHotelSchema = z.object({
  name: z.string().min(2),
  code: z.string().min(2).max(16),
  city: z.string().min(2),
  state: z.string().min(2),
  address: z.string().optional(),
  phone: z.string().optional(),
  gstin: z.string().optional(),
  gstRate: z.number().min(0).max(28).default(12),
});

export async function GET() {
  try {
    const ctx = await getRequiredSessionContext();
    const hotelWhere = getScopedHotelFilter(ctx);

    const hotels = await prisma.hotel.findMany({
      where: hotelWhere,
      include: {
        _count: {
          select: { rooms: true, bookings: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({ hotels });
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

    const [org, currentCount] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: ctx.organizationId },
        select: { maxHotels: true, subscriptionStatus: true },
      }),
      prisma.hotel.count({
        where: { organizationId: ctx.organizationId },
      }),
    ]);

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
          error: `Hotel quota reached (${currentCount}/${org.maxHotels}). Upgrade your plan on the Pricing page.`,
        },
        { status: 403 }
      );
    }

    const hotel = await prisma.hotel.create({
      data: {
        organizationId: ctx.organizationId,
        name: parsed.data.name.trim(),
        code: parsed.data.code.trim().toUpperCase(),
        city: parsed.data.city.trim(),
        state: parsed.data.state.trim(),
        address: parsed.data.address?.trim() || null,
        phone: parsed.data.phone?.trim() || null,
        gstin: parsed.data.gstin?.trim() || null,
        gstRate: parsed.data.gstRate,
      },
    });

    publishOrgEvent(ctx.organizationId, hotel.id, "hotel:created");

    return NextResponse.json({ hotel }, { status: 201 });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to create hotel"
    );
    return NextResponse.json({ error }, { status });
  }
}
