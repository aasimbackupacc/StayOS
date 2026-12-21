import { redirect } from "next/navigation";
import { getScopedHotelFilter, getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { HotelsClient } from "@/components/HotelsClient";

export const instant = false;

export default async function HotelsPage() {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  if (ctx.role === "FRONT_DESK" || (ctx.role !== "ORG_ADMIN" && !ctx.hotelId)) {
    redirect("/dashboard");
  }

  const hotels = await prisma.hotel.findMany({
    where: getScopedHotelFilter(ctx),
    include: {
      _count: {
        select: { rooms: true, bookings: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const serialized = hotels.map((h) => ({
    id: h.id,
    name: h.name,
    code: h.code,
    city: h.city,
    state: h.state,
    gstRate: h.gstRate.toString(),
    _count: h._count,
  }));

  return (
    <HotelsClient
      initialHotels={serialized}
      isAdmin={ctx.role === "ORG_ADMIN"}
      assignedHotelId={ctx.hotelId}
    />
  );
}
