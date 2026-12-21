import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

const shiftRoomSchema = z.object({
  targetRoomId: z.string().min(1),
  nightlyRate: z.number().positive().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getRequiredSessionContext();
    const hotelWhere = getScopedHotelFilter(ctx);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = shiftRoomSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid shift request" },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({
        where: {
          id,
          organizationId: ctx.organizationId,
          ...(hotelWhere.id ? { hotelId: hotelWhere.id } : {}),
          status: "CHECKED_IN",
        },
      });

      if (!booking) {
        throw new Error("BOOKING_NOT_FOUND");
      }

      if (booking.roomId === parsed.data.targetRoomId) {
        throw new Error("SAME_ROOM");
      }

      const targetRoom = await tx.room.findFirst({
        where: {
          id: parsed.data.targetRoomId,
          hotelId: booking.hotelId,
          hotel: { organizationId: ctx.organizationId },
        },
      });

      if (!targetRoom) {
        throw new Error("ROOM_NOT_FOUND");
      }

      if (targetRoom.status !== "AVAILABLE") {
        throw new Error("ROOM_NOT_AVAILABLE");
      }

      if (booking.roomId) {
        await tx.room.update({
          where: { id: booking.roomId },
          data: { status: "AVAILABLE" },
        });
      }

      await tx.room.update({
        where: { id: targetRoom.id },
        data: { status: "OCCUPIED" },
      });

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          roomId: targetRoom.id,
          nightlyRate: parsed.data.nightlyRate ?? booking.nightlyRate,
        },
        include: { room: true },
      });
    });

    publishOrgEvent(ctx.organizationId, updated.hotelId, "booking:updated");

    return NextResponse.json({ booking: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "SAME_ROOM") {
      return NextResponse.json(
        { error: "Guest is already assigned to this room" },
        { status: 400 }
      );
    }
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to shift room"
    );
    return NextResponse.json({ error }, { status });
  }
}
