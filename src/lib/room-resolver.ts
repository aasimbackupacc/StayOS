import type { Prisma } from "@prisma/client";

function inferFloorFromRoomNumber(roomNumber: string): string {
  const digits = roomNumber.replace(/[^\d]/g, "");
  if (digits.length >= 3) {
    return digits.slice(0, digits.length - 2) || "1";
  }
  return "1";
}

/**
 * Resolves an existing room by ID or number, or automatically provisions a new
 * Room record when Front Desk enters a room number and rate manually.
 */
export async function resolveOrCreateManualRoom(
  tx: Prisma.TransactionClient,
  params: {
    hotelId: string;
    organizationId: string;
    roomId?: string;
    roomNumber?: string;
    nightlyRate?: number;
    requireAvailable?: boolean;
    occupyImmediately?: boolean;
  }
) {
  const cleanRoomNumber = params.roomNumber?.trim();

  if (!params.roomId && !cleanRoomNumber) {
    throw new Error("ROOM_REQUIRED");
  }

  const room = params.roomId
    ? await tx.room.findFirst({
        where: {
          id: params.roomId,
          hotelId: params.hotelId,
          hotel: { organizationId: params.organizationId },
        },
      })
    : await tx.room.findFirst({
        where: {
          hotelId: params.hotelId,
          hotel: { organizationId: params.organizationId },
          roomNumber: { equals: cleanRoomNumber!, mode: "insensitive" },
        },
      });

  if (!room) {
    if (!cleanRoomNumber) {
      throw new Error("ROOM_NOT_FOUND");
    }
    return tx.room.create({
      data: {
        hotelId: params.hotelId,
        roomNumber: cleanRoomNumber,
        floor: inferFloorFromRoomNumber(cleanRoomNumber),
        roomType: "DELUXE",
        basePrice:
          params.nightlyRate && params.nightlyRate > 0
            ? params.nightlyRate
            : 2500,
        status: params.occupyImmediately ? "OCCUPIED" : "AVAILABLE",
      },
    });
  }

  if (params.requireAvailable && room.status !== "AVAILABLE") {
    throw new Error("ROOM_NOT_AVAILABLE");
  }

  return tx.room.update({
    where: { id: room.id },
    data: {
      ...(params.occupyImmediately ? { status: "OCCUPIED" } : {}),
      ...(params.nightlyRate && params.nightlyRate > 0
        ? { basePrice: params.nightlyRate }
        : {}),
    },
  });
}
