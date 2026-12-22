import { getScopedHotelFilter, getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BillingClient } from "@/components/BillingClient";

export const instant = false;

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ hotelId?: string }>;
}) {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  const isAdmin = ctx.role === "ORG_ADMIN";

  if (!isAdmin && !ctx.hotelId) {
    return <BillingClient hotels={[]} unassignedNotice={true} />;
  }

  const params = await searchParams;
  const [hotels, org] = await Promise.all([
    prisma.hotel.findMany({
      where: getScopedHotelFilter(ctx),
      select: {
        id: true,
        name: true,
        code: true,
        city: true,
        gstin: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      select: { name: true, logoUrl: true },
    }),
  ]);

  const initialHotelId =
    isAdmin && params.hotelId && hotels.some((h) => h.id === params.hotelId)
      ? params.hotelId
      : isAdmin
        ? ""
        : hotels[0]?.id || "";

  return (
    <BillingClient
      hotels={hotels}
      isAdmin={isAdmin}
      initialHotelId={initialHotelId}
      organizationName={org?.name ?? ctx.organizationName}
      organizationLogo={org?.logoUrl ?? null}
    />
  );
}
