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
import { resolveOrCreateManualRoom } from "@/lib/room-resolver";
import { recordCheckInStaff } from "@/lib/booking-staff-audit";
import { recordFrontDeskActivity } from "@/lib/activity-logs";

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
  roomNumber: z.string().trim().min(1).max(16).optional(),
  bookingType: z.enum(["WALK_IN", "ADVANCE"]).optional(),
  leadSource: z.string().min(1).optional(),
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  nightlyRate: z.coerce.number().positive("Nightly rate must be greater than ₹0").optional(),
  advancePaid: z.coerce.number().min(0).optional(),
  notes: z.string().optional(),
});

function deriveOrgPrefix(orgName: string): string {
  const cleaned = orgName.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (!cleaned) return "ORG";
  return cleaned.slice(0, 3);
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  );
}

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

    const createBookingTx = () =>
      prisma.$transaction(async (tx) => {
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

        const org = await tx.organization.findUnique({
          where: { id: ctx.organizationId },
          select: { name: true },
        });
        const prefix = deriveOrgPrefix(org?.name || ctx.organizationName);

        const existingPrefixed = await tx.booking.findMany({
          where: {
            bookingCode: { startsWith: `${prefix}-` },
          },
          select: { organizationId: true, bookingCode: true },
        });

        const orgCodePattern = new RegExp(`^${prefix}-(\\d+)$`);
        const globallyUsed = new Set(
          existingPrefixed.map((row) => row.bookingCode)
        );
        let maxOrgSeq = 0;
        for (const row of existingPrefixed) {
          if (row.organizationId !== ctx.organizationId) continue;
          const match = orgCodePattern.exec(row.bookingCode);
          if (match) {
            const parsedNum = Number.parseInt(match[1], 10);
            if (Number.isFinite(parsedNum) && parsedNum > maxOrgSeq) {
              maxOrgSeq = parsedNum;
            }
          }
        }

        const formatOrgBookingCode = (seq: number) =>
          `${prefix}-${String(seq).padStart(2, "0")}`;

        let nextSeq = maxOrgSeq + 1;
        while (globallyUsed.has(formatOrgBookingCode(nextSeq))) {
          nextSeq += 1;
        }
        const bookingCode = formatOrgBookingCode(nextSeq);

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

    let result: Awaited<ReturnType<typeof createBookingTx>> | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        result = await createBookingTx();
        break;
      } catch (txErr) {
        if (attempt < 2 && isUniqueConstraintError(txErr)) {
          continue;
        }
        throw txErr;
      }
    }
    if (!result) {
      throw new Error("Could not allocate unique booking reference code");
    }

    if (result.status === "CHECKED_IN") {
      await recordCheckInStaff(result.id, ctx.name);
      await recordFrontDeskActivity({
        organizationId: ctx.organizationId,
        hotelId: result.hotelId,
        bookingId: result.id,
        actionType: "CHECK_IN",
        actionLabel: "Guest Checked In",
        details: `${result.leadSource} • Tariff ₹${Number(result.nightlyRate).toFixed(0)}`,
        roomNumber: result.room?.roomNumber ?? null,
        guestName: result.guest.fullName,
        performedById: ctx.userId,
        performedByName: ctx.name,
        performedByRole: ctx.role,
      });
    } else if (result.status === "PENDING_ASSIGNMENT") {
      await recordFrontDeskActivity({
        organizationId: ctx.organizationId,
        hotelId: result.hotelId,
        bookingId: result.id,
        actionType: "PENDING_CHECKIN",
        actionLabel: "Tablet Check-In Submitted",
        details: `Pending room assignment • ${result.bookingCode}`,
        roomNumber: null,
        guestName: result.guest.fullName,
        performedById: ctx.userId,
        performedByName: ctx.name,
        performedByRole: ctx.role,
      });
    } else if (result.status === "RESERVED") {
      await recordFrontDeskActivity({
        organizationId: ctx.organizationId,
        hotelId: result.hotelId,
        bookingId: result.id,
        actionType: "RESERVATION",
        actionLabel: "Advance Reservation Created",
        details: `${result.leadSource} • Tariff ₹${Number(result.nightlyRate).toFixed(0)}`,
        roomNumber: result.room?.roomNumber ?? null,
        guestName: result.guest.fullName,
        performedById: ctx.userId,
        performedByName: ctx.name,
        performedByRole: ctx.role,
      });
    }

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
          include: { guest: true, room: true },
        });
      }

      // PENDING_ASSIGNMENT -> Front desk manually assigns room number & nightly rate
      if (!data.roomId && !data.roomNumber) {
        throw new Error("ROOM_REQUIRED");
      }

      const nextType = data.bookingType || "WALK_IN";
      const isImmediateCheckIn = nextType === "WALK_IN";

      const targetRoom = await resolveOrCreateManualRoom(tx, {
        hotelId: existing.hotelId,
        organizationId: ctx.organizationId,
        roomId: data.roomId,
        roomNumber: data.roomNumber,
        nightlyRate: data.nightlyRate,
        requireAvailable: isImmediateCheckIn,
        occupyImmediately: isImmediateCheckIn,
      });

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
        include: { guest: true, room: true },
      });
    });

    if (booking.status === "CHECKED_IN") {
      await recordCheckInStaff(booking.id, ctx.name);
      await recordFrontDeskActivity({
        organizationId: ctx.organizationId,
        hotelId: booking.hotelId,
        bookingId: booking.id,
        actionType: "CHECK_IN",
        actionLabel: "Assigned & Checked In",
        details: `${booking.leadSource} • Tariff ₹${Number(booking.nightlyRate).toFixed(0)}`,
        roomNumber: booking.room?.roomNumber ?? null,
        guestName: booking.guest.fullName,
        performedById: ctx.userId,
        performedByName: ctx.name,
        performedByRole: ctx.role,
      });
    } else if (booking.status === "RESERVED") {
      await recordFrontDeskActivity({
        organizationId: ctx.organizationId,
        hotelId: booking.hotelId,
        bookingId: booking.id,
        actionType: "RESERVATION",
        actionLabel: "Room Assigned (Reserved)",
        details: `${booking.leadSource} • Tariff ₹${Number(booking.nightlyRate).toFixed(0)}`,
        roomNumber: booking.room?.roomNumber ?? null,
        guestName: booking.guest.fullName,
        performedById: ctx.userId,
        performedByName: ctx.name,
        performedByRole: ctx.role,
      });
    }

    publishOrgEvent(ctx.organizationId, booking.hotelId, "booking:updated");

    return NextResponse.json({ booking });
  } catch (err) {
    if (err instanceof Error && err.message === "ROOM_REQUIRED") {
      return NextResponse.json(
        { error: "Please enter a room number to assign" },
        { status: 400 }
      );
    }
    const { status, error } = getErrorStatusAndMessage(err, "Check-in failed");
    return NextResponse.json({ error }, { status });
  }
}
