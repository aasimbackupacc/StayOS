import { NextResponse } from "next/server";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);
    const { id } = await context.params;

    const room = await prisma.room.findFirst({
      where: {
        id,
        hotel: { organizationId: ctx.organizationId },
      },
      include: {
        _count: { select: { bookings: true } },
      },
    });

    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    if (room.status === "OCCUPIED") {
      return NextResponse.json(
        { error: "Cannot delete an occupied room. Check out the guest first." },
        { status: 409 }
      );
    }

    if (room._count.bookings > 0) {
      return NextResponse.json(
        {
          error:
            "This room has past booking records and cannot be deleted.",
        },
        { status: 409 }
      );
    }

    await prisma.room.delete({ where: { id: room.id } });
    publishOrgEvent(ctx.organizationId, room.hotelId, "room:updated");

    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to delete room"
    );
    return NextResponse.json({ error }, { status });
  }
}
