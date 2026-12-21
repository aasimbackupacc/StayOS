import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

const chargeSchema = z.object({
  description: z.string().min(2),
  category: z.enum(["FOOD", "LAUNDRY", "EXTRA_BED", "LATE_CHECKOUT", "OTHER"]),
  amount: z.number().positive(),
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
    const parsed = chargeSchema.safeParse(body);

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
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Active checked-in booking not found" },
        { status: 404 }
      );
    }

    const charge = await prisma.extraCharge.create({
      data: {
        bookingId: booking.id,
        description: parsed.data.description.trim(),
        category: parsed.data.category,
        amount: parsed.data.amount,
      },
    });

    publishOrgEvent(ctx.organizationId, booking.hotelId, "charge:added");

    return NextResponse.json({ charge }, { status: 201 });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to add charge"
    );
    return NextResponse.json({ error }, { status });
  }
}
