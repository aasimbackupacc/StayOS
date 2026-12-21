import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ManageRoomsClient } from "@/components/ManageRoomsClient";

export const instant = false;

export default async function ManageRoomsPage() {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  if (ctx.role !== "ORG_ADMIN") {
    redirect("/dashboard");
  }

  const [hotels, rooms] = await Promise.all([
    prisma.hotel.findMany({
      where: { organizationId: ctx.organizationId },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.room.findMany({
      where: { hotel: { organizationId: ctx.organizationId } },
      include: {
        hotel: { select: { id: true, name: true } },
        _count: { select: { bookings: true } },
      },
      orderBy: [{ hotelId: "asc" }, { roomNumber: "asc" }],
    }),
  ]);

  const serializedRooms = rooms.map((r) => ({
    id: r.id,
    hotelId: r.hotelId,
    roomNumber: r.roomNumber,
    floor: r.floor,
    status: r.status,
    bookingCount: r._count.bookings,
    hotelName: r.hotel.name,
  }));

  return <ManageRoomsClient hotels={hotels} initialRooms={serializedRooms} />;
}
