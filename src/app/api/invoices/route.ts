import { NextResponse } from "next/server";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  getScopedHotelFilter,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function parseTzOffset(raw: string | null): number {
  if (!raw) return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(-840, Math.min(840, Math.trunc(parsed)));
}

export async function GET(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    const { searchParams } = new URL(req.url);

    const range = searchParams.get("range") || "today";
    const dateParam = searchParams.get("date");
    const tzOffset = parseTzOffset(searchParams.get("tzOffset"));
    const requestedHotelId = searchParams.get("hotelId") || null;

    const hotelWhere = getScopedHotelFilter(ctx, requestedHotelId);
    const scopedHotelId =
      typeof hotelWhere.id === "string" ? hotelWhere.id : null;

    let sinceDate: Date | undefined;
    let untilDate: Date | undefined;

    if (range === "date" && dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const [y, m, d] = dateParam.split("-").map(Number);
      const startMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) + tzOffset * 60_000;
      sinceDate = new Date(startMs);
      untilDate = new Date(startMs + 24 * 60 * 60 * 1000 - 1);
    } else if (range === "today") {
      const clientNow = new Date(Date.now() - tzOffset * 60_000);
      const startMs =
        Date.UTC(
          clientNow.getUTCFullYear(),
          clientNow.getUTCMonth(),
          clientNow.getUTCDate(),
          0,
          0,
          0,
          0
        ) +
        tzOffset * 60_000;
      sinceDate = new Date(startMs);
      untilDate = new Date(startMs + 24 * 60 * 60 * 1000 - 1);
    } else if (range === "7d") {
      sinceDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    } else if (range === "30d") {
      sinceDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    }

    const invoices = await prisma.invoice.findMany({
      where: {
        organizationId: ctx.organizationId,
        ...(scopedHotelId ? { hotelId: scopedHotelId } : {}),
        ...(sinceDate || untilDate
          ? {
              issuedAt: {
                ...(sinceDate ? { gte: sinceDate } : {}),
                ...(untilDate ? { lte: untilDate } : {}),
              },
            }
          : {}),
      },
      include: {
        organization: {
          select: {
            name: true,
            gstin: true,
          },
        },
        hotel: {
          select: {
            id: true,
            name: true,
            city: true,
            address: true,
            gstin: true,
            phone: true,
          },
        },
        booking: {
          select: {
            bookingCode: true,
            checkInExpected: true,
            checkOutExpected: true,
            checkedInAt: true,
            checkedOutAt: true,
            adults: true,
            children: true,
            leadSource: true,
            nightlyRate: true,
            advancePaid: true,
            guest: {
              select: {
                fullName: true,
                phone: true,
                email: true,
                companyName: true,
                gstin: true,
                idProofType: true,
                idProofNumber: true,
                idProofFileName: true,
                idProofDataUrl: true,
                signatureDataUrl: true,
              },
            },
            room: { select: { roomNumber: true, roomType: true } },
            extraCharges: {
              orderBy: { createdAt: "asc" },
              select: {
                id: true,
                description: true,
                category: true,
                amount: true,
              },
            },
          },
        },
      },
      orderBy: { issuedAt: "desc" },
      take: 500,
    });

    const serialized = invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      organizationName: inv.organization.name,
      hotelName: inv.hotel.name,
      hotelLogoUrl: inv.hotel.address?.startsWith("data:image/")
        ? inv.hotel.address
        : null,
      hotelCity: inv.hotel.city !== "-" ? inv.hotel.city : null,
      hotelPhone: inv.hotel.phone ?? null,
      hotelGstin: inv.hotel.gstin || inv.organization.gstin || null,
      bookingCode: inv.booking.bookingCode,
      roomSubtotal: Number(inv.roomSubtotal),
      extrasSubtotal: Number(inv.extrasSubtotal),
      discount: Number(inv.discount),
      taxableAmount: Number(inv.taxableAmount),
      cgstAmount: Number(inv.cgstAmount),
      sgstAmount: Number(inv.sgstAmount),
      totalAmount: Number(inv.totalAmount),
      amountPaid: Number(inv.amountPaid),
      paymentMode: inv.paymentMode,
      issuedAt: inv.issuedAt.toISOString(),
      guestName: inv.booking.guest.fullName,
      guestPhone: inv.booking.guest.phone,
      guestEmail: inv.booking.guest.email ?? null,
      guestCompanyName: inv.booking.guest.companyName ?? null,
      guestGstin: inv.booking.guest.gstin ?? null,
      guestIdProofType: inv.booking.guest.idProofType ?? null,
      guestIdProofNumber: inv.booking.guest.idProofNumber ?? null,
      guestIdProofFileName: inv.booking.guest.idProofFileName ?? null,
      guestIdProofDataUrl: inv.booking.guest.idProofDataUrl ?? null,
      guestSignatureDataUrl: inv.booking.guest.signatureDataUrl ?? null,
      roomNumber: inv.booking.room?.roomNumber ?? "N/A",
      roomType: inv.booking.room?.roomType ?? null,
      nightlyRate: Number(inv.booking.nightlyRate),
      adults: inv.booking.adults,
      children: inv.booking.children,
      advancePaid: Number(inv.booking.advancePaid),
      checkInExpected: (
        inv.booking.checkedInAt || inv.booking.checkInExpected
      ).toISOString(),
      checkOutExpected: (
        inv.booking.checkedOutAt || inv.booking.checkOutExpected
      ).toISOString(),
      extraCharges: inv.booking.extraCharges.map((c) => ({
        id: c.id,
        description: c.description,
        category: c.category,
        amount: Number(c.amount),
      })),
    }));

    return NextResponse.json({ invoices: serialized });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to load invoices"
    );
    return NextResponse.json({ error }, { status });
  }
}
