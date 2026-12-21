import { redirect } from "next/navigation";
import { getScopedHotelFilter, getSessionContext } from "@/lib/auth";
import { BYPASS_RAZORPAY_CHECKOUT, buildHotelQuotaInfo } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { HotelsClient } from "@/components/HotelsClient";

export const instant = false;

export default async function HotelsPage() {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  if (ctx.role !== "ORG_ADMIN") {
    redirect("/dashboard");
  }

  const hotelWhere = getScopedHotelFilter(ctx);

  const [hotels, org] = await Promise.all([
    prisma.hotel.findMany({
      where: hotelWhere,
      include: {
        _count: {
          select: { rooms: true, bookings: true },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      select: {
        maxHotels: true,
        maxLogins: true,
        subscriptionStatus: true,
        razorpaySubscriptionId: true,
      },
    }),
  ]);

  const serialized = hotels.map((h) => ({
    id: h.id,
    name: h.name,
    code: h.code,
    city: h.city,
    state: h.state,
    gstRate: h.gstRate.toString(),
    logoDataUrl: h.address?.startsWith("data:image/") ? h.address : null,
    _count: h._count,
  }));

  const initialQuota = org ? buildHotelQuotaInfo(org) : null;

  return (
    <HotelsClient
      initialHotels={serialized}
      isAdmin={true}
      initialQuota={initialQuota}
      bypassRazorpay={BYPASS_RAZORPAY_CHECKOUT}
    />
  );
}
