import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getScopedHotelFilter, getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CheckInClient } from "@/components/CheckInClient";

export const instant = false;

export default async function CheckInPage({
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
      <CheckInClient
        hotels={[]}
        isAdmin={false}
        unassignedNotice={true}
      />
    );
  }

  const params = await searchParams;
  const rawHotels = await prisma.hotel.findMany({
    where: getScopedHotelFilter(ctx),
    select: {
      id: true,
      name: true,
      code: true,
      city: true,
      address: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const hotels = rawHotels.map((h) => ({
    id: h.id,
    name: h.name,
    code: h.code,
    city: h.city,
    logoDataUrl: h.address?.startsWith("data:image/") ? h.address : null,
  }));

  const initialHotelId =
    isAdmin && params.hotelId && hotels.some((h) => h.id === params.hotelId)
      ? params.hotelId
      : hotels[0]?.id;

  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-stone-500">Loading Check-In...</div>
      }
    >
      <CheckInClient
        hotels={hotels}
        isAdmin={isAdmin}
        initialHotelId={initialHotelId}
      />
    </Suspense>
  );
}
