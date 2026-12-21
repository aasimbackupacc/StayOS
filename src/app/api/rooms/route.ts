import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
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

function inferFloorFromRoomNumber(roomNumber: string): string {
  const digits = roomNumber.replace(/[^\d]/g, "");
  if (digits.length >= 3) {
    return digits.slice(0, digits.length - 2) || "1";
  }
  return "1";
}

const singleRoomSchema = z.object({
  mode: z.literal("single").optional(),
  hotelId: z.string().min(1, "Please select a hotel"),
  roomNumber: z.string().trim().min(1, "Room number is required").max(16),
  floor: z.string().trim().max(16).optional(),
});

const bulkRoomSchema = z.object({
  mode: z.literal("bulk"),
  hotelId: z.string().min(1, "Please select a hotel"),
  prefix: z.string().trim().max(8).default(""),
  startNumber: z.coerce.number().int().min(1).max(99999),
  endNumber: z.coerce.number().int().min(1).max(99999),
  floor: z.string().trim().max(16).optional(),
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
        _count: { select: { bookings: true } },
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
    requireRoles(ctx, ["ORG_ADMIN"]);

    const body = await req.json();

    if (body?.mode === "bulk") {
      const parsed = bulkRoomSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid room range data" },
          { status: 400 }
        );
      }

      const { hotelId, prefix, startNumber, endNumber, floor } = parsed.data;
      if (endNumber < startNumber) {
        return NextResponse.json(
          {
            error:
              "Ending room number must be greater than or equal to start number.",
          },
          { status: 400 }
        );
      }

      const count = endNumber - startNumber + 1;
      if (count > 50) {
        return NextResponse.json(
          { error: "You can add up to 50 rooms per range batch." },
          { status: 400 }
        );
      }

      const hotel = await assertHotelAccess(ctx, hotelId);
      const existing = await prisma.room.findMany({
        where: { hotelId: hotel.id },
        select: { roomNumber: true },
      });
      const existingSet = new Set(
        existing.map((r) => r.roomNumber.toUpperCase())
      );

      const cleanPrefix = prefix.trim();
      const candidates: string[] = [];
      for (let num = startNumber; num <= endNumber; num++) {
        candidates.push(`${cleanPrefix}${num}`);
      }

      const toCreate = candidates
        .filter((num) => !existingSet.has(num.toUpperCase()))
        .map((roomNumber) => ({
          hotelId: hotel.id,
          roomNumber,
          floor: floor?.trim() || inferFloorFromRoomNumber(roomNumber),
          roomType: "DELUXE" as const,
          basePrice: 0,
        }));

      const skippedNumbers = candidates.filter((num) =>
        existingSet.has(num.toUpperCase())
      );

      if (toCreate.length === 0) {
        return NextResponse.json(
          {
            error: `All ${count} room number(s) already exist in ${hotel.name}.`,
          },
          { status: 409 }
        );
      }

      await prisma.room.createMany({
        data: toCreate,
        skipDuplicates: true,
      });

      publishOrgEvent(ctx.organizationId, hotel.id, "room:created");

      return NextResponse.json(
        {
          createdCount: toCreate.length,
          skippedNumbers,
          hotelName: hotel.name,
        },
        { status: 201 }
      );
    }

    const parsed = singleRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid room data" },
        { status: 400 }
      );
    }

    const hotel = await assertHotelAccess(ctx, parsed.data.hotelId);
    const cleanRoomNumber = parsed.data.roomNumber.trim();

    const room = await prisma.room.create({
      data: {
        hotelId: hotel.id,
        roomNumber: cleanRoomNumber,
        floor:
          parsed.data.floor?.trim() ||
          inferFloorFromRoomNumber(cleanRoomNumber),
        roomType: "DELUXE",
        basePrice: 0,
      },
    });

    publishOrgEvent(ctx.organizationId, hotel.id, "room:created");

    return NextResponse.json({ room }, { status: 201 });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error:
            "A room with this number already exists in the selected hotel.",
        },
        { status: 409 }
      );
    }
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to add room"
    );
    return NextResponse.json({ error }, { status });
  }
}
