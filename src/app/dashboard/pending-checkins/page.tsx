import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getScopedHotelFilter, getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PendingCheckInsClient } from "@/components/PendingCheckInsClient";

export const instant = false;

export default async function PendingCheckInsPage({
  searchParams,
}: {
  searchParams: Promise<{ hotelId?: string }>;
}) {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  if (ctx.role === "ORG_ADMIN") {
    redirect("/dashboard/reports");
  }

  const isAdmin = false;

  if (!isAdmin && !ctx.hotelId) {
    return (
      <PendingCheckInsClient
        hotels={[]}
        isAdmin={false}
        unassignedNotice={true}
      />
    );
  }

  const params = await searchParams;
  const hotels = await prisma.hotel.findMany({
    where: getScopedHotelFilter(ctx),
    include: {
      rooms: {
        where: { status: "AVAILABLE" },
        orderBy: { roomNumber: "asc" },
      },
      bookings: {
        where: { status: "PENDING_ASSIGNMENT" },
        include: { guest: true },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const serialized = hotels.map((h) => ({
    id: h.id,
    name: h.name,
    code: h.code,
    city: h.city,
    gstRate: Number(h.gstRate),
    availableRooms: h.rooms.map((r) => ({
      id: r.id,
      roomNumber: r.roomNumber,
      floor: r.floor,
      roomType: r.roomType,
      basePrice: Number(r.basePrice),
    })),
    pendingBookings: h.bookings.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      checkInExpected: b.checkInExpected.toISOString(),
      checkOutExpected: b.checkOutExpected.toISOString(),
      adults: b.adults,
      children: b.children,
      vehicleNumber: b.vehicleNumber,
      createdAt: b.createdAt.toISOString(),
      guest: {
        fullName: b.guest.fullName,
        phone: b.guest.phone,
        email: b.guest.email,
        nationality: b.guest.nationality,
        address: b.guest.address,
        idProofType: b.guest.idProofType,
        idProofNumber: b.guest.idProofNumber,
        idProofFileName: b.guest.idProofFileName,
        idProofDataUrl: b.guest.idProofDataUrl,
        signatureDataUrl: b.guest.signatureDataUrl,
      },
    })),
  }));

  const initialHotelId =
    isAdmin && params.hotelId && serialized.some((h) => h.id === params.hotelId)
      ? params.hotelId
      : serialized[0]?.id;

  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-stone-500">
          Loading Pending Check-Ins...
        </div>
      }
    >
      <PendingCheckInsClient
        hotels={serialized}
        isAdmin={isAdmin}
        initialHotelId={initialHotelId}
      />
    </Suspense>
  );
}
