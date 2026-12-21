import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateNights } from "@/lib/utils";
import { publishOrgEvent } from "@/lib/realtime";
import { recordCheckOutStaff } from "@/lib/booking-staff-audit";
import { recordFrontDeskActivity } from "@/lib/activity-logs";

const checkoutSchema = z.object({
  discount: z.number().min(0).default(0),
  gstRate: z.number().min(0).max(100).optional(),
  paymentMode: z
    .enum(["CASH", "UPI", "CARD", "CORPORATE", "RAZORPAY"])
    .default("UPI"),
  markRoomAvailable: z.boolean().default(false),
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
    const parsed = checkoutSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid checkout payload" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({
        where: {
          id,
          organizationId: ctx.organizationId,
          ...(hotelWhere.id ? { hotelId: hotelWhere.id } : {}),
          status: "CHECKED_IN",
        },
        include: {
          hotel: true,
          extraCharges: true,
          guest: { select: { fullName: true } },
          room: { select: { roomNumber: true } },
        },
      });

      if (!booking) {
        throw new Error("BOOKING_NOT_FOUND");
      }

      const now = new Date();
      const nights = calculateNights(
        booking.checkedInAt || booking.checkInExpected,
        now
      );
      const roomSubtotal = Number(booking.nightlyRate) * nights;
      const extrasSubtotal = booking.extraCharges.reduce(
        (sum, c) => sum + Number(c.amount),
        0
      );
      const discount = Math.min(parsed.data.discount, roomSubtotal + extrasSubtotal);
      const taxableAmount = Math.max(0, roomSubtotal + extrasSubtotal - discount);

      const gstRate =
        parsed.data.gstRate !== undefined
          ? parsed.data.gstRate
          : Number(booking.hotel.gstRate ?? 12);
      const totalGst = Number(((taxableAmount * gstRate) / 100).toFixed(2));
      const cgstAmount = Number((totalGst / 2).toFixed(2));
      const sgstAmount = Number((totalGst - cgstAmount).toFixed(2));
      const totalAmount = Number((taxableAmount + totalGst).toFixed(2));

      const invoiceNumber = `INV-${now.getFullYear()}-${Date.now()
        .toString()
        .slice(-6)}`;

      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          organizationId: ctx.organizationId,
          hotelId: booking.hotelId,
          bookingId: booking.id,
          roomSubtotal,
          extrasSubtotal,
          discount,
          taxableAmount,
          cgstAmount,
          sgstAmount,
          totalAmount,
          amountPaid: totalAmount,
          paymentMode: parsed.data.paymentMode,
        },
      });

      const updatedBooking = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "CHECKED_OUT",
          checkedOutAt: now,
        },
      });

      if (booking.roomId) {
        await tx.room.update({
          where: { id: booking.roomId },
          data: {
            status: "AVAILABLE",
          },
        });
      }

      return {
        booking: updatedBooking,
        invoice,
        nights,
        gstRate,
        guestName: booking.guest.fullName,
        roomNumber: booking.room?.roomNumber ?? null,
      };
    });

    await recordCheckOutStaff(result.booking.id, ctx.name);
    await recordFrontDeskActivity({
      organizationId: ctx.organizationId,
      hotelId: result.invoice.hotelId,
      bookingId: result.booking.id,
      actionType: "CHECK_OUT",
      actionLabel: "Guest Checked Out & Billed",
      details: `${result.invoice.invoiceNumber} • ₹${Number(
        result.invoice.totalAmount
      ).toFixed(2)} (${result.invoice.paymentMode}, GST ${result.gstRate}%)`,
      roomNumber: result.roomNumber,
      guestName: result.guestName,
      performedById: ctx.userId,
      performedByName: ctx.name,
      performedByRole: ctx.role,
    });

    publishOrgEvent(
      ctx.organizationId,
      result.invoice.hotelId,
      "checkout:completed"
    );

    return NextResponse.json(result);
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(err, "Checkout failed");
    return NextResponse.json({ error }, { status });
  }
}
