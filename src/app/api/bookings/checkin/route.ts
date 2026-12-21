import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertHotelAccess,
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

const checkInSchema = z.object({
  hotelId: z.string().min(1),
  roomId: z.string().min(1).optional().nullable(),
  bookingType: z.enum(["WALK_IN", "ADVANCE"]).default("WALK_IN"),
  leadSource: z.string().min(1).default("Tablet Self Check-In"),
  guest: z.object({
    fullName: z.string().min(2),
    phone: z.string().min(7),
    email: z.string().email().optional().or(z.literal("")),
    nationality: z.string().default("Indian"),
    address: z.string().optional(),
    idProofType: z
      .enum(["AADHAAR", "PASSPORT", "DRIVING_LICENSE", "VOTER_ID"])
      .optional(),
    idProofNumber: z.string().optional(),
    idProofFileName: z.string().optional(),
    idProofDataUrl: z.string().optional(),
    signatureDataUrl: z
      .string()
      .min(1, "Guest signature is required")
      .refine((v) => v.startsWith("data:image/"), "Invalid signature format")
      .optional(),
    companyName: z.string().optional(),
    gstin: z.string().optional(),
  }),
  checkInExpected: z.string(),
  checkOutExpected: z.string(),
  checkInTime: z.string().default("13:30"),
  checkOutTime: z.string().default("11:00"),
  adults: z.number().int().min(1).default(1),
  children: z.number().int().min(0).default(0),
  vehicleNumber: z.string().optional(),
  nightlyRate: z.number().nonnegative().default(0),
  advancePaid: z.number().min(0).default(0),
  notes: z.string().optional(),
});

const assignDeskSchema = z.object({
  bookingId: z.string().min(1),
  roomId: z.string().min(1).optional(),
  bookingType: z.enum(["WALK_IN", "ADVANCE"]).optional(),
  leadSource: z.string().min(1).optional(),
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  nightlyRate: z.number().positive().optional(),
  advancePaid: z.number().min(0).optional(),
  notes: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    const body = await req.json();
    const parsed = checkInSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid check-in data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    // Enforce that non-admin users can only check in guests for their assigned hotel.
    await assertHotelAccess(ctx, data.hotelId);

    const hasRoom = Boolean(data.roomId);
    const isWalkInWithRoom = hasRoom && data.bookingType === "WALK_IN";

    const result = await prisma.$transaction(async (tx) => {
      let roomId: string | null = null;
      if (data.roomId) {
        const room = await tx.room.findFirst({
          where: {
            id: data.roomId,
            hotelId: data.hotelId,
            hotel: { organizationId: ctx.organizationId },
          },
        });

        if (!room) {
          throw new Error("ROOM_NOT_FOUND");
        }

        if (isWalkInWithRoom && room.status !== "AVAILABLE") {
          throw new Error("ROOM_NOT_AVAILABLE");
        }
        roomId = room.id;
      }

      const guest = await tx.guest.create({
        data: {
          organizationId: ctx.organizationId,
          fullName: data.guest.fullName.trim(),
          phone: data.guest.phone.trim(),
          email: data.guest.email?.trim() || null,
          nationality: data.guest.nationality?.trim() || "Indian",
          address: data.guest.address?.trim() || null,
          idProofType: data.guest.idProofType || null,
          idProofNumber: data.guest.idProofNumber?.trim() || null,
          idProofFileName: data.guest.idProofFileName || null,
          idProofDataUrl: data.guest.idProofDataUrl || null,
          signatureDataUrl: data.guest.signatureDataUrl || null,
          companyName: data.guest.companyName?.trim() || null,
          gstin: data.guest.gstin?.trim() || null,
        },
      });

      const bookingCode = `DC-${Date.now().toString().slice(-6)}-${Math.floor(
        10 + Math.random() * 90
      )}`;

      const status = !hasRoom
        ? "PENDING_ASSIGNMENT"
        : isWalkInWithRoom
          ? "CHECKED_IN"
          : "RESERVED";

      const booking = await tx.booking.create({
        data: {
          bookingCode,
          organizationId: ctx.organizationId,
          hotelId: data.hotelId,
          roomId,
          guestId: guest.id,
          createdById: ctx.userId,
          bookingType: data.bookingType,
          leadSource: data.leadSource,
          status,
          checkInExpected: new Date(data.checkInExpected),
          checkOutExpected: new Date(data.checkOutExpected),
          checkInTime: data.checkInTime,
          checkOutTime: data.checkOutTime,
          checkedInAt: status === "CHECKED_IN" ? new Date() : null,
          adults: data.adults,
          children: data.children,
          vehicleNumber: data.vehicleNumber?.trim().toUpperCase() || null,
          nightlyRate: data.nightlyRate,
          advancePaid: data.advancePaid,
          notes: data.notes?.trim() || null,
        },
        include: { guest: true, room: true },
      });

      if (status === "CHECKED_IN" && roomId) {
        await tx.room.update({
          where: { id: roomId },
          data: { status: "OCCUPIED" },
        });
      }

      return booking;
    });

    publishOrgEvent(
      ctx.organizationId,
      data.hotelId,
      result.status === "PENDING_ASSIGNMENT"
        ? "checkin:created"
        : "booking:updated"
    );

    return NextResponse.json({ booking: result }, { status: 201 });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(err, "Check-in failed");
    return NextResponse.json({ error }, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    const hotelWhere = getScopedHotelFilter(ctx);
    const body = await req.json();
    const parsed = assignDeskSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid assignment data" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const booking = await prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findFirst({
        where: {
          id: data.bookingId,
          organizationId: ctx.organizationId,
          ...(hotelWhere.id ? { hotelId: hotelWhere.id } : {}),
          status: { in: ["PENDING_ASSIGNMENT", "RESERVED"] },
        },
        include: { room: true },
      });

      if (!existing) throw new Error("BOOKING_NOT_FOUND");

      if (existing.status === "RESERVED") {
        if (!existing.room || existing.room.status !== "AVAILABLE") {
          throw new Error("ROOM_NOT_AVAILABLE");
        }

        await tx.room.update({
          where: { id: existing.room.id },
          data: { status: "OCCUPIED" },
        });

        return tx.booking.update({
          where: { id: existing.id },
          data: { status: "CHECKED_IN", checkedInAt: new Date() },
        });
      }

      // PENDING_ASSIGNMENT -> Front desk assigns room and completes office details
      if (!data.roomId) {
        throw new Error("ROOM_REQUIRED");
      }

      const targetRoom = await tx.room.findFirst({
        where: {
          id: data.roomId,
          hotelId: existing.hotelId,
          hotel: { organizationId: ctx.organizationId },
        },
      });

      if (!targetRoom) throw new Error("ROOM_NOT_FOUND");

      const nextType = data.bookingType || "WALK_IN";
      const isImmediateCheckIn = nextType === "WALK_IN";

      if (isImmediateCheckIn && targetRoom.status !== "AVAILABLE") {
        throw new Error("ROOM_NOT_AVAILABLE");
      }

      if (isImmediateCheckIn) {
        await tx.room.update({
          where: { id: targetRoom.id },
          data: { status: "OCCUPIED" },
        });
      }

      return tx.booking.update({
        where: { id: existing.id },
        data: {
          roomId: targetRoom.id,
          bookingType: nextType,
          leadSource: data.leadSource?.trim() || "Walk-in Direct",
          checkInTime: data.checkInTime || existing.checkInTime,
          checkOutTime: data.checkOutTime || existing.checkOutTime,
          nightlyRate: data.nightlyRate ?? Number(targetRoom.basePrice),
          advancePaid: data.advancePaid ?? 0,
          notes: data.notes?.trim() || existing.notes,
          status: isImmediateCheckIn ? "CHECKED_IN" : "RESERVED",
          checkedInAt: isImmediateCheckIn ? new Date() : null,
        },
      });
    });

    publishOrgEvent(ctx.organizationId, booking.hotelId, "booking:updated");

    return NextResponse.json({ booking });
  } catch (err) {
    if (err instanceof Error && err.message === "ROOM_REQUIRED") {
      return NextResponse.json(
        { error: "Please select a room to assign" },
        { status: 400 }
      );
    }
    const { status, error } = getErrorStatusAndMessage(err, "Check-in failed");
    return NextResponse.json({ error }, { status });
  }
}
