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

const updateChargeSchema = z.object({
  description: z.string().min(2),
  category: z.enum(["FOOD", "LAUNDRY", "EXTRA_BED", "LATE_CHECKOUT", "OTHER"]),
  amount: z.number().positive(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; chargeId: string }> }
) {
  try {
    const ctx = await getRequiredSessionContext();
    const hotelWhere = getScopedHotelFilter(ctx);
    const { id, chargeId } = await context.params;
    const body = await req.json();
    const parsed = updateChargeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid charge" },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findFirst({
      where: {
        id,
        organizationId: ctx.organizationId,
        ...(hotelWhere.id ? { hotelId: hotelWhere.id } : {}),
        status: "CHECKED_IN",
      },
      include: {
        guest: { select: { fullName: true } },
        room: { select: { roomNumber: true } },
      },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Active checked-in booking not found" },
        { status: 404 }
      );
    }

    const existing = await prisma.extraCharge.findFirst({
      where: { id: chargeId, bookingId: booking.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Charge not found" }, { status: 404 });
    }

    const charge = await prisma.extraCharge.update({
      where: { id: existing.id },
      data: {
        description: parsed.data.description.trim(),
        category: parsed.data.category,
        amount: parsed.data.amount,
      },
    });

    await recordFrontDeskActivity({
      organizationId: ctx.organizationId,
      hotelId: booking.hotelId,
      bookingId: booking.id,
      actionType: "CHARGE_UPDATED",
      actionLabel: "Extra Charge Updated",
      details: `${charge.description} (${charge.category}) • ₹${Number(
        charge.amount
      ).toFixed(2)}`,
      roomNumber: booking.room?.roomNumber ?? null,
      guestName: booking.guest.fullName,
      performedById: ctx.userId,
      performedByName: ctx.name,
      performedByRole: ctx.role,
    });

    publishOrgEvent(ctx.organizationId, booking.hotelId, "booking:updated");

    return NextResponse.json({ charge });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to update charge"
    );
    return NextResponse.json({ error }, { status });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; chargeId: string }> }
) {
  try {
    const ctx = await getRequiredSessionContext();
    const hotelWhere = getScopedHotelFilter(ctx);
    const { id, chargeId } = await context.params;

    const booking = await prisma.booking.findFirst({
      where: {
        id,
        organizationId: ctx.organizationId,
        ...(hotelWhere.id ? { hotelId: hotelWhere.id } : {}),
        status: "CHECKED_IN",
      },
      include: {
        guest: { select: { fullName: true } },
        room: { select: { roomNumber: true } },
      },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Active checked-in booking not found" },
        { status: 404 }
      );
    }

    const existing = await prisma.extraCharge.findFirst({
      where: { id: chargeId, bookingId: booking.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Charge not found" }, { status: 404 });
    }

    await prisma.extraCharge.delete({
      where: { id: existing.id },
    });

    await recordFrontDeskActivity({
      organizationId: ctx.organizationId,
      hotelId: booking.hotelId,
      bookingId: booking.id,
      actionType: "CHARGE_DELETED",
      actionLabel: "Extra Charge Removed",
      details: `Removed ${existing.description} (${existing.category}) • ₹${Number(
        existing.amount
      ).toFixed(2)}`,
      roomNumber: booking.room?.roomNumber ?? null,
      guestName: booking.guest.fullName,
      performedById: ctx.userId,
      performedByName: ctx.name,
      performedByRole: ctx.role,
    });

    publishOrgEvent(ctx.organizationId, booking.hotelId, "booking:updated");

    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to delete charge"
    );
    return NextResponse.json({ error }, { status });
  }
}
