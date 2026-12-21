import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";
import { recordFrontDeskActivity } from "@/lib/activity-logs";

const statusSchema = z.object({
  status: z.enum(["AVAILABLE", "CLEANING", "MAINTENANCE"]),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getRequiredSessionContext();
    const hotelWhere = getScopedHotelFilter(ctx);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = statusSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const room = await prisma.room.findFirst({
      where: {
        id,
        hotel: hotelWhere,
      },
    });

    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    if (room.status === "OCCUPIED") {
      return NextResponse.json(
        { error: "Cannot change status while room is occupied. Check out guest first." },
        { status: 409 }
      );
    }

    const updated = await prisma.room.update({
      where: { id: room.id },
      data: { status: parsed.data.status },
    });

    await recordFrontDeskActivity({
      organizationId: ctx.organizationId,
      hotelId: room.hotelId,
      actionType: "ROOM_STATUS",
      actionLabel: "Room Status Changed",
      details: `Room #${room.roomNumber} set to ${parsed.data.status}`,
      roomNumber: room.roomNumber,
      performedById: ctx.userId,
      performedByName: ctx.name,
      performedByRole: ctx.role,
    });

    publishOrgEvent(ctx.organizationId, room.hotelId, "room:updated");

    return NextResponse.json({ room: updated });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to update room"
    );
    return NextResponse.json({ error }, { status });
  }
}
