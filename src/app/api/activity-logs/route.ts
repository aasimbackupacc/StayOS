import { NextResponse } from "next/server";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
  requireRoles,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getFrontDeskActivityLogs } from "@/lib/activity-logs";
import { getBookingStaffAuditMap } from "@/lib/booking-staff-audit";

export async function GET(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireRoles(ctx, ["ORG_ADMIN", "HOTEL_MANAGER"]);

    const { searchParams } = new URL(req.url);
    const range = searchParams.get("range") || "today";
    const dateParam = searchParams.get("date");
    const requestedHotelId = searchParams.get("hotelId") || null;
    const hotelWhere = getScopedHotelFilter(ctx, requestedHotelId);
    const scopedHotelId =
      typeof hotelWhere.id === "string" ? hotelWhere.id : null;

    let sinceDate: Date | undefined;
    let untilDate: Date | undefined;
    const now = new Date();

    if (range === "date" && dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const [y, m, d] = dateParam.split("-").map(Number);
      sinceDate = new Date(y, m - 1, d, 0, 0, 0, 0);
      untilDate = new Date(y, m - 1, d, 23, 59, 59, 999);
    } else if (range === "today") {
      sinceDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (range === "7d") {
      sinceDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (range === "30d") {
      sinceDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const [persistedLogs, bookings, members] = await Promise.all([
      getFrontDeskActivityLogs({
        organizationId: ctx.organizationId,
        hotelId: scopedHotelId,
        sinceDate,
        untilDate,
        limit: 400,
      }),
      prisma.booking.findMany({
        where: {
          organizationId: ctx.organizationId,
          ...(scopedHotelId ? { hotelId: scopedHotelId } : {}),
          ...(sinceDate && untilDate
            ? {
                OR: [
                  { createdAt: { gte: sinceDate, lte: untilDate } },
                  { checkedInAt: { gte: sinceDate, lte: untilDate } },
                  { checkedOutAt: { gte: sinceDate, lte: untilDate } },
                ],
              }
            : sinceDate
              ? {
                  OR: [
                    { createdAt: { gte: sinceDate } },
                    { checkedInAt: { gte: sinceDate } },
                    { checkedOutAt: { gte: sinceDate } },
                  ],
                }
              : {}),
        },
        select: {
          id: true,
          bookingCode: true,
          hotelId: true,
          status: true,
          leadSource: true,
          nightlyRate: true,
          checkedInAt: true,
          checkedOutAt: true,
          createdAt: true,
          hotel: { select: { name: true } },
          room: { select: { roomNumber: true } },
          guest: { select: { fullName: true } },
          createdBy: { select: { name: true } },
          extraCharges: {
            select: {
              id: true,
              description: true,
              category: true,
              amount: true,
              createdAt: true,
            },
          },
          invoice: {
            select: {
              invoiceNumber: true,
              totalAmount: true,
              paymentMode: true,
              issuedAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 250,
      }),
      prisma.organizationMember.findMany({
        where: {
          organizationId: ctx.organizationId,
          ...(scopedHotelId ? { hotelId: scopedHotelId } : {}),
          role: "FRONT_DESK",
        },
        select: {
          user: { select: { name: true } },
        },
      }),
    ]);

    const bookingIds = bookings.map((b) => b.id);
    const staffAuditMap = await getBookingStaffAuditMap(bookingIds);

    // Track explicit logs already recorded so historical backfill doesn't duplicate
    const seenKeys = new Set<string>();
    for (const l of persistedLogs) {
      if (l.bookingId) {
        seenKeys.add(`${l.bookingId}:${l.actionType}`);
      }
    }

    const combinedLogs = persistedLogs.map((l) => ({
      id: l.id,
      hotelId: l.hotelId,
      hotelName: l.hotelName,
      bookingId: l.bookingId,
      actionType: l.actionType,
      actionLabel: l.actionLabel,
      details: l.details,
      roomNumber: l.roomNumber,
      guestName: l.guestName,
      performedByName: l.performedByName,
      performedByRole: l.performedByRole,
      createdAt: new Date(l.createdAt).toISOString(),
    }));

    const inWindow = (dt: Date) => {
      if (sinceDate && dt < sinceDate) return false;
      if (untilDate && dt > untilDate) return false;
      return true;
    };

    for (const b of bookings) {
      const audit = staffAuditMap[b.id];
      const checkinStaff =
        audit?.checkedInByName ?? b.createdBy?.name ?? "Front Desk";
      const checkoutStaff = audit?.checkedOutByName ?? "Front Desk";
      const roomNo = b.room?.roomNumber ?? null;

      if (
        b.checkedInAt &&
        inWindow(b.checkedInAt) &&
        !seenKeys.has(`${b.id}:CHECK_IN`)
      ) {
        combinedLogs.push({
          id: `legacy-checkin-${b.id}`,
          hotelId: b.hotelId,
          hotelName: b.hotel.name,
          bookingId: b.id,
          actionType: "CHECK_IN",
          actionLabel: "Guest Checked In",
          details: `${b.leadSource} • Tariff ₹${Number(b.nightlyRate).toFixed(0)}`,
          roomNumber: roomNo,
          guestName: b.guest.fullName,
          performedByName: checkinStaff,
          performedByRole: "FRONT_DESK",
          createdAt: b.checkedInAt.toISOString(),
        });
      } else if (
        b.status === "PENDING_ASSIGNMENT" &&
        inWindow(b.createdAt) &&
        !seenKeys.has(`${b.id}:PENDING_CHECKIN`)
      ) {
        combinedLogs.push({
          id: `legacy-pending-${b.id}`,
          hotelId: b.hotelId,
          hotelName: b.hotel.name,
          bookingId: b.id,
          actionType: "PENDING_CHECKIN",
          actionLabel: "Tablet Check-In Submitted",
          details: `Pending room assignment • ${b.bookingCode}`,
          roomNumber: roomNo,
          guestName: b.guest.fullName,
          performedByName: b.createdBy?.name ?? "Guest Tablet",
          performedByRole: "FRONT_DESK",
          createdAt: b.createdAt.toISOString(),
        });
      }

      if (!seenKeys.has(`${b.id}:CHARGE_ADDED`)) {
        for (const c of b.extraCharges) {
          if (inWindow(c.createdAt)) {
            combinedLogs.push({
              id: `legacy-charge-${c.id}`,
              hotelId: b.hotelId,
              hotelName: b.hotel.name,
              bookingId: b.id,
              actionType: "CHARGE_ADDED",
              actionLabel: "Extra Charge Added",
              details: `${c.description} (${c.category}) • ₹${Number(
                c.amount
              ).toFixed(2)}`,
              roomNumber: roomNo,
              guestName: b.guest.fullName,
              performedByName: checkinStaff,
              performedByRole: "FRONT_DESK",
              createdAt: c.createdAt.toISOString(),
            });
          }
        }
      }

      if (
        b.checkedOutAt &&
        inWindow(b.checkedOutAt) &&
        !seenKeys.has(`${b.id}:CHECK_OUT`)
      ) {
        const invDetails = b.invoice
          ? `${b.invoice.invoiceNumber} • ₹${Number(
              b.invoice.totalAmount
            ).toFixed(2)} (${b.invoice.paymentMode})`
          : "Guest checked out";
        combinedLogs.push({
          id: `legacy-checkout-${b.id}`,
          hotelId: b.hotelId,
          hotelName: b.hotel.name,
          bookingId: b.id,
          actionType: "CHECK_OUT",
          actionLabel: "Guest Checked Out & Billed",
          details: invDetails,
          roomNumber: roomNo,
          guestName: b.guest.fullName,
          performedByName: checkoutStaff,
          performedByRole: "FRONT_DESK",
          createdAt: b.checkedOutAt.toISOString(),
        });
      }
    }

    combinedLogs.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const staffNames = Array.from(
      new Set([
        ...members.map((m) => m.user.name),
        ...combinedLogs.map((l) => l.performedByName),
      ])
    )
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

    return NextResponse.json({
      logs: combinedLogs,
      staffNames,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to load activity logs"
    );
    return NextResponse.json({ error }, { status });
  }
}
