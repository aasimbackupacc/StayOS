import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getScopedHotelFilter, getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { FrontDeskClient } from "@/components/FrontDeskClient";

export const instant = false;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ hotelId?: string; tab?: string }>;
}) {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  if (ctx.role === "ORG_ADMIN") {
    redirect("/dashboard/reports");
  }

  const params = await searchParams;
  if (params.tab === "billing") {
    redirect("/dashboard/billing");
  }

  const isAdmin = false;

  // Non-admin logins without a hotel assignment must never fall back to org-wide data.
  if (!isAdmin && !ctx.hotelId) {
    return (
      <Suspense
        fallback={
          <div className="p-6 text-sm text-stone-500">
            Loading Front Desk...
          </div>
        }
      >
        <FrontDeskClient
          hotels={[]}
          isAdmin={false}
          unassignedNotice={true}
        />
      </Suspense>
    );
  }

  const hotelWhere = getScopedHotelFilter(ctx);

  const hotels = await prisma.hotel.findMany({
    where: hotelWhere,
    include: {
      organization: {
        select: { name: true, gstin: true },
      },
      rooms: {
        orderBy: { roomNumber: "asc" },
        include: {
          bookings: {
            where: { status: "CHECKED_IN" },
            include: {
              guest: true,
              extraCharges: { orderBy: { createdAt: "asc" } },
            },
            take: 1,
          },
        },
      },
      bookings: {
        where: { status: { in: ["PENDING_ASSIGNMENT", "RESERVED"] } },
        include: {
          guest: true,
          room: { select: { id: true, roomNumber: true, roomType: true } },
          extraCharges: true,
        },
        orderBy: { createdAt: "desc" },
      },
      invoices: {
        include: {
          booking: {
            include: {
              guest: { select: { fullName: true, phone: true } },
              room: { select: { roomNumber: true, roomType: true } },
            },
          },
        },
        orderBy: { issuedAt: "desc" },
        take: 30,
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const serialized = hotels.map((h) => ({
    id: h.id,
    name: h.name,
    organizationName: h.organization.name,
    code: h.code,
    city: h.city,
    phone: h.phone ?? null,
    gstin: h.gstin || h.organization.gstin || null,
    logoDataUrl: h.address?.startsWith("data:image/") ? h.address : null,
    gstRate: Number(h.gstRate),
    rooms: h.rooms.map((r) => {
      const active = r.bookings[0];
      return {
        id: r.id,
        roomNumber: r.roomNumber,
        floor: r.floor,
        roomType: r.roomType,
        basePrice: Number(r.basePrice),
        status: r.status,
        activeBooking: active
          ? {
              id: active.id,
              bookingCode: active.bookingCode,
              status: active.status,
              checkInExpected: active.checkInExpected.toISOString(),
              checkOutExpected: active.checkOutExpected.toISOString(),
              checkedInAt: active.checkedInAt?.toISOString() ?? null,
              nightlyRate: Number(active.nightlyRate),
              advancePaid: Number(active.advancePaid),
              adults: active.adults,
              children: active.children,
              guest: {
                fullName: active.guest.fullName,
                phone: active.guest.phone,
                idProofType: active.guest.idProofType,
                idProofNumber: active.guest.idProofNumber,
                signatureDataUrl: active.guest.signatureDataUrl,
              },
              extraCharges: active.extraCharges.map((c) => ({
                id: c.id,
                description: c.description,
                category: c.category,
                amount: Number(c.amount),
              })),
            }
          : null,
      };
    }),
    pendingCount: h.bookings.filter((b) => b.status === "PENDING_ASSIGNMENT")
      .length,
    reservedBookings: h.bookings
      .filter((b) => b.status === "RESERVED" && b.room !== null)
      .map((b) => ({
        id: b.id,
        bookingCode: b.bookingCode,
        status: b.status,
        checkInExpected: b.checkInExpected.toISOString(),
        checkOutExpected: b.checkOutExpected.toISOString(),
        checkedInAt: b.checkedInAt?.toISOString() ?? null,
        nightlyRate: Number(b.nightlyRate),
        advancePaid: Number(b.advancePaid),
        adults: b.adults,
        children: b.children,
        guest: {
          fullName: b.guest.fullName,
          phone: b.guest.phone,
          idProofType: b.guest.idProofType,
          idProofNumber: b.guest.idProofNumber,
          signatureDataUrl: b.guest.signatureDataUrl,
        },
        extraCharges: [],
        room: b.room!,
      })),
    invoices: h.invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      roomSubtotal: Number(inv.roomSubtotal),
      extrasSubtotal: Number(inv.extrasSubtotal),
      discount: Number(inv.discount),
      cgstAmount: Number(inv.cgstAmount),
      sgstAmount: Number(inv.sgstAmount),
      totalAmount: Number(inv.totalAmount),
      paymentMode: inv.paymentMode,
      issuedAt: inv.issuedAt.toISOString(),
      guestName: inv.booking.guest.fullName,
      guestPhone: inv.booking.guest.phone,
      roomNumber: inv.booking.room?.roomNumber ?? "N/A",
    })),
  }));

  const initialHotelId =
    isAdmin && params.hotelId && serialized.some((h) => h.id === params.hotelId)
      ? params.hotelId
      : serialized[0]?.id;

  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-stone-500">Loading Front Desk...</div>
      }
    >
      <FrontDeskClient
        hotels={serialized}
        isAdmin={isAdmin}
        initialHotelId={initialHotelId}
      />
    </Suspense>
  );
}
