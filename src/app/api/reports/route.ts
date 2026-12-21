import { NextResponse } from "next/server";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
  requireRoles,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireRoles(ctx, ["ORG_ADMIN", "HOTEL_MANAGER"]);

    const { searchParams } = new URL(req.url);
    const range = searchParams.get("range") || "30d";
    const requestedHotelId = searchParams.get("hotelId") || null;
    const hotelWhere = getScopedHotelFilter(ctx, requestedHotelId);

    let sinceDate: Date | undefined;
    const now = new Date();
    if (range === "today") {
      sinceDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (range === "7d") {
      sinceDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (range === "30d") {
      sinceDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const hotels = await prisma.hotel.findMany({
      where: hotelWhere,
      include: {
        rooms: { select: { id: true, status: true } },
        bookings: {
          where: sinceDate ? { createdAt: { gte: sinceDate } } : undefined,
          select: { id: true, status: true, checkedInAt: true, checkedOutAt: true },
        },
        invoices: {
          where: sinceDate ? { issuedAt: { gte: sinceDate } } : undefined,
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
    });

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
      const checkIns = h.bookings.filter((b) => b.checkedInAt !== null).length;
      const checkOuts = h.bookings.filter((b) => b.checkedOutAt !== null).length;

      return {
        id: h.id,
        name: h.name,
        code: h.code,
        city: h.city,
        totalRooms,
        occupiedRooms,
        occupancyPct,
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
        acc.checkIns += h.checkIns;
        acc.checkOuts += h.checkOuts;
        acc.revenue += h.revenue;
        acc.gstCollected += h.gstCollected;
        return acc;
      },
      {
        totalRooms: 0,
        occupiedRooms: 0,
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

    return NextResponse.json({
      summary: {
        ...summary,
        occupancyPct:
          summary.totalRooms > 0
            ? Math.round((summary.occupiedRooms / summary.totalRooms) * 100)
            : 0,
      },
      hotelBreakdown,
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
