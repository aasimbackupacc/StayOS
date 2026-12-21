import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

const updateHotelSchema = z.object({
  name: z.string().trim().min(2, "Hotel name must be at least 2 characters"),
  logoDataUrl: z.string().max(1_500_000).nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);
    const { id } = await context.params;

    const body = await req.json();
    const parsed = updateHotelSchema.safeParse(body);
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

    const existing = await prisma.hotel.findFirst({
      where: {
        id,
        organizationId: ctx.organizationId,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Hotel not found" }, { status: 404 });
    }

    const nextAddress =
      parsed.data.logoDataUrl === undefined
        ? existing.address
        : parsed.data.logoDataUrl;

    const updated = await prisma.hotel.update({
      where: { id: existing.id },
      data: {
        name: parsed.data.name.trim(),
        address: nextAddress,
      },
    });

    publishOrgEvent(ctx.organizationId, updated.id, "hotel:updated");

    return NextResponse.json({
      hotel: {
        ...updated,
        logoDataUrl: updated.address?.startsWith("data:image/")
          ? updated.address
          : null,
      },
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to update hotel"
    );
    return NextResponse.json({ error }, { status });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);
    const { id } = await context.params;

    const existing = await prisma.hotel.findFirst({
      where: {
        id,
        organizationId: ctx.organizationId,
      },
      select: { id: true, name: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Hotel not found" }, { status: 404 });
    }

    // Delete dependent records in FK-safe order because Booking->Room and Invoice->Booking use Restrict.
    await prisma.$transaction(async (tx) => {
      await tx.invoice.deleteMany({ where: { hotelId: existing.id } });
      await tx.extraCharge.deleteMany({
        where: { booking: { hotelId: existing.id } },
      });
      await tx.booking.deleteMany({ where: { hotelId: existing.id } });
      await tx.room.deleteMany({ where: { hotelId: existing.id } });
      await tx.organizationMember.updateMany({
        where: { hotelId: existing.id },
        data: { hotelId: null },
      });
      await tx.hotel.delete({ where: { id: existing.id } });
    });

    publishOrgEvent(ctx.organizationId, existing.id, "hotel:deleted");

    return NextResponse.json({
      ok: true,
      deletedId: existing.id,
      deletedName: existing.name,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to delete hotel"
    );
    return NextResponse.json({ error }, { status });
  }
}
