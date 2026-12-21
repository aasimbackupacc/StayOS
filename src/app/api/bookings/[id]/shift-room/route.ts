import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";
import { resolveOrCreateManualRoom } from "@/lib/room-resolver";
import { recordFrontDeskActivity } from "@/lib/activity-logs";

const shiftRoomSchema = z
  .object({
    targetRoomId: z.string().min(1).optional(),
    targetRoomNumber: z.string().trim().min(1).max(16).optional(),
    nightlyRate: z.coerce.number().positive().optional(),
  })
  .refine((d) => Boolean(d.targetRoomId || d.targetRoomNumber), {
    message: "Please enter a target room number",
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
        include: { room: true, guest: { select: { fullName: true } } },
      });

      if (!booking) {
        throw new Error("BOOKING_NOT_FOUND");
      }

      if (
        (parsed.data.targetRoomId &&
          booking.roomId === parsed.data.targetRoomId) ||
        (parsed.data.targetRoomNumber &&
          booking.room?.roomNumber.toLowerCase() ===
            parsed.data.targetRoomNumber.trim().toLowerCase())
      ) {
        throw new Error("SAME_ROOM");
      }

      const targetRoom = await resolveOrCreateManualRoom(tx, {
        hotelId: booking.hotelId,
        organizationId: ctx.organizationId,
        roomId: parsed.data.targetRoomId,
        roomNumber: parsed.data.targetRoomNumber,
        nightlyRate: parsed.data.nightlyRate ?? Number(booking.nightlyRate),
        requireAvailable: true,
        occupyImmediately: true,
      });

      if (booking.roomId) {
        await tx.room.update({
          where: { id: booking.roomId },
          data: { status: "AVAILABLE" },
        });
      }

      const updatedBooking = await tx.booking.update({
        where: { id: booking.id },
        data: {
          roomId: targetRoom.id,
          nightlyRate: parsed.data.nightlyRate ?? booking.nightlyRate,
        },
        include: { room: true },
      });
      return {
        updatedBooking,
        oldRoomNumber: booking.room?.roomNumber ?? "—",
        guestName: booking.guest.fullName,
      };
    });

    await recordFrontDeskActivity({
      organizationId: ctx.organizationId,
      hotelId: updated.updatedBooking.hotelId,
      bookingId: updated.updatedBooking.id,
      actionType: "ROOM_SHIFT",
      actionLabel: "Room Shifted",
      details: `Shifted from #${updated.oldRoomNumber} → #${
        updated.updatedBooking.room?.roomNumber ?? "—"
      } (₹${Number(updated.updatedBooking.nightlyRate).toFixed(0)}/night)`,
      roomNumber: updated.updatedBooking.room?.roomNumber ?? null,
      guestName: updated.guestName,
      performedById: ctx.userId,
      performedByName: ctx.name,
      performedByRole: ctx.role,
    });

    publishOrgEvent(
      ctx.organizationId,
      updated.updatedBooking.hotelId,
      "booking:updated"
    );

    return NextResponse.json({ booking: updated.updatedBooking });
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
