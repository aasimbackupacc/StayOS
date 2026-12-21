import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertHotelAccess,
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
  requireRoles,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

const createRoomSchema = z.object({
  hotelId: z.string().min(1),
  roomNumber: z.string().min(1).max(16),
  floor: z.string().default("1"),
  roomType: z.enum(["STANDARD", "DELUXE", "SUITE", "EXECUTIVE"]),
  basePrice: z.number().positive(),
  maxOccupancy: z.number().int().min(1).max(10).default(2),
});

export async function GET(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    const { searchParams } = new URL(req.url);
    const requestedHotelId = searchParams.get("hotelId");
    const hotelWhere = getScopedHotelFilter(ctx, requestedHotelId);

    const rooms = await prisma.room.findMany({
      where: {
        hotel: hotelWhere,
      },
      include: {
        hotel: { select: { id: true, name: true, code: true, gstRate: true } },
        bookings: {
          where: { status: "CHECKED_IN" },
          include: { guest: true, extraCharges: true },
          take: 1,
        },
      },
      orderBy: [{ hotelId: "asc" }, { roomNumber: "asc" }],
    });

    return NextResponse.json({ rooms });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to fetch rooms"
    );
    return NextResponse.json({ error }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireRoles(ctx, ["ORG_ADMIN", "HOTEL_MANAGER"]);

    const body = await req.json();
    const parsed = createRoomSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid room data" },
        { status: 400 }
      );
    }

    const hotel = await assertHotelAccess(ctx, parsed.data.hotelId);

    const room = await prisma.room.create({
      data: {
        hotelId: hotel.id,
        roomNumber: parsed.data.roomNumber.trim(),
        floor: parsed.data.floor.trim(),
        roomType: parsed.data.roomType,
        basePrice: parsed.data.basePrice,
        maxOccupancy: parsed.data.maxOccupancy,
      },
    });

    publishOrgEvent(ctx.organizationId, hotel.id, "room:created");

    return NextResponse.json({ room }, { status: 201 });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to add room"
    );
    return NextResponse.json({ error }, { status });
  }
}
