import { NextResponse } from "next/server";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
  requireRoles,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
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

    const bookingsWhere =
      sinceDate && untilDate
        ? {
            OR: [
              { createdAt: { gte: sinceDate, lte: untilDate } },
              { checkedInAt: { gte: sinceDate, lte: untilDate } },
              { checkedOutAt: { gte: sinceDate, lte: untilDate } },
            ],
          }
        : sinceDate
        ? { createdAt: { gte: sinceDate } }
        : undefined;

    const invoicesWhere =
      sinceDate && untilDate
        ? { issuedAt: { gte: sinceDate, lte: untilDate } }
        : sinceDate
        ? { issuedAt: { gte: sinceDate } }
        : undefined;

    const OTA_SOURCES = new Set([
      "makemytrip",
      "goibibo",
      "booking.com",
      "airbnb",
      "agoda",
    ]);

    const [organization, hotels] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: ctx.organizationId },
        select: { name: true, logoUrl: true },
      }),
      prisma.hotel.findMany({
      where: hotelWhere,
      include: {
        rooms: { select: { id: true, status: true } },
        bookings: {
          where: bookingsWhere,
          select: {
            id: true,
            status: true,
            leadSource: true,
            nightlyRate: true,
            checkedInAt: true,
            checkedOutAt: true,
            createdAt: true,
            room: { select: { roomNumber: true } },
            guest: { select: { fullName: true } },
            createdBy: { select: { name: true } },
            extraCharges: { select: { description: true, amount: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        invoices: {
          where: invoicesWhere,
          select: {
            id: true,
            invoiceNumber: true,
            totalAmount: true,
            cgstAmount: true,
            sgstAmount: true,
            paymentMode: true,
            issuedAt: true,
            booking: {
              select: {
                bookingCode: true,
                guest: { select: { fullName: true, phone: true } },
                room: { select: { roomNumber: true } },
              },
            },
          },
          orderBy: { issuedAt: "desc" },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    ]);

    const hotelBreakdown = hotels.map((h) => {
      const totalRooms = h.rooms.length;
      const occupiedRooms = h.rooms.filter((r) => r.status === "OCCUPIED").length;
      const occupancyPct =
        totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;
      const revenue = h.invoices.reduce(
        (sum, inv) => sum + Number(inv.totalAmount),
        0
      );
      const gstCollected = h.invoices.reduce(
        (sum, inv) => sum + Number(inv.cgstAmount) + Number(inv.sgstAmount),
        0
      );
      const checkIns = h.bookings.filter((b) => {
        if (!b.checkedInAt) return false;
        if (sinceDate && untilDate) {
          return b.checkedInAt >= sinceDate && b.checkedInAt <= untilDate;
        }
        return true;
      }).length;
      const checkOuts = h.bookings.filter((b) => {
        if (!b.checkedOutAt) return false;
        if (sinceDate && untilDate) {
          return b.checkedOutAt >= sinceDate && b.checkedOutAt <= untilDate;
        }
        return true;
      }).length;
      const otaBookings = h.bookings.filter((b) =>
        OTA_SOURCES.has(b.leadSource.toLowerCase().trim())
      ).length;
      const walkInBookings = h.bookings.filter((b) => {
        const src = b.leadSource.toLowerCase().trim();
        return src.includes("walk-in") || src.includes("tablet");
      }).length;
      const ratedBookings = h.bookings.filter((b) => Number(b.nightlyRate) > 0);
      const rateSum = ratedBookings.reduce(
        (sum, b) => sum + Number(b.nightlyRate),
        0
      );
      const arr =
        ratedBookings.length > 0 ? Math.round(rateSum / ratedBookings.length) : 0;
      const stayBookings = h.bookings.filter(
        (b) => b.status === "CHECKED_IN" || b.status === "CHECKED_OUT"
      );
      const paidRoomsSold = stayBookings.length;
      const totalTariff = stayBookings.reduce(
        (sum, b) => sum + Number(b.nightlyRate),
        0
      );

      return {
        id: h.id,
        name: h.name,
        code: h.code,
        city: h.city,
        totalRooms,
        occupiedRooms,
        occupancyPct,
        walkInBookings,
        otaBookings,
        paidRoomsSold,
        totalTariff,
        arr,
        rateSum,
        ratedCount: ratedBookings.length,
        checkIns,
        checkOuts,
        revenue,
        gstCollected,
      };
    });

    const summary = hotelBreakdown.reduce(
      (acc, h) => {
        acc.totalRooms += h.totalRooms;
        acc.occupiedRooms += h.occupiedRooms;
        acc.walkInBookings += h.walkInBookings;
        acc.otaBookings += h.otaBookings;
        acc.paidRoomsSold += h.paidRoomsSold;
        acc.totalTariff += h.totalTariff;
        acc.rateSum += h.rateSum;
        acc.ratedCount += h.ratedCount;
        acc.checkIns += h.checkIns;
        acc.checkOuts += h.checkOuts;
        acc.revenue += h.revenue;
        acc.gstCollected += h.gstCollected;
        return acc;
      },
      {
        totalRooms: 0,
        occupiedRooms: 0,
        walkInBookings: 0,
        otaBookings: 0,
        paidRoomsSold: 0,
        totalTariff: 0,
        rateSum: 0,
        ratedCount: 0,
        checkIns: 0,
        checkOuts: 0,
        revenue: 0,
        gstCollected: 0,
      }
    );

    const recentInvoices = hotels
      .flatMap((h) =>
        h.invoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          hotelName: h.name,
          hotelCode: h.code,
          guestName: inv.booking.guest.fullName,
          guestPhone: inv.booking.guest.phone,
          roomNumber: inv.booking.room?.roomNumber ?? "N/A",
          totalAmount: Number(inv.totalAmount),
          gstAmount: Number(inv.cgstAmount) + Number(inv.sgstAmount),
          paymentMode: inv.paymentMode,
          issuedAt: inv.issuedAt,
        }))
      )
      .sort(
        (a, b) =>
          new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()
      )
      .slice(0, 50);

    const allBookingIds = hotels.flatMap((h) => h.bookings.map((b) => b.id));
    const staffAuditMap = await getBookingStaffAuditMap(allBookingIds);

    const stayLogs = hotels
      .flatMap((h) =>
        h.bookings
          .filter((b) => b.status === "CHECKED_IN" || b.status === "CHECKED_OUT")
          .map((b) => {
            const audit = staffAuditMap[b.id];
            const extraServiceTotal = b.extraCharges.reduce(
              (sum, c) => sum + Number(c.amount),
              0
            );
            return {
              id: b.id,
              hotelName: h.name,
              roomNumber: b.room?.roomNumber ?? "—",
              tariff: Number(b.nightlyRate),
              extraService: extraServiceTotal,
              extraServiceCount: b.extraCharges.length,
              bookingSource: b.leadSource,
              checkinBy:
                audit?.checkedInByName ?? b.createdBy?.name ?? "Front Desk",
              checkoutBy:
                audit?.checkedOutByName ??
                (b.checkedOutAt ? "Front Desk" : null),
              checkedInAt: b.checkedInAt ?? b.createdAt,
              checkedOutAt: b.checkedOutAt,
              status: b.status,
              createdAt: b.createdAt,
            };
          })
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    return NextResponse.json({
      organization: {
        name: organization?.name ?? ctx.organizationName,
        logoUrl: organization?.logoUrl ?? null,
      },
      summary: {
        ...summary,
        arr:
          summary.ratedCount > 0
            ? Math.round(summary.rateSum / summary.ratedCount)
            : 0,
        occupancyPct:
          summary.totalRooms > 0
            ? Math.round((summary.occupiedRooms / summary.totalRooms) * 100)
            : 0,
      },
      hotelBreakdown,
      stayLogs,
      recentInvoices,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to load reports"
    );
    return NextResponse.json({ error }, { status });
  }
}
