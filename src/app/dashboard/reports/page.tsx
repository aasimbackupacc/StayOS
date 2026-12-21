import { redirect } from "next/navigation";
import { getScopedHotelFilter, getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ReportsClient } from "@/components/ReportsClient";

export const instant = false;

export default async function ReportsPage() {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  if (ctx.role === "FRONT_DESK" || (ctx.role !== "ORG_ADMIN" && !ctx.hotelId)) {
    redirect("/dashboard");
  }

  const [hotels, org] = await Promise.all([
    prisma.hotel.findMany({
      where: getScopedHotelFilter(ctx),
      select: { id: true, name: true, code: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      select: { name: true, logoUrl: true },
    }),
  ]);

  return (
    <ReportsClient
      hotels={hotels}
      isAdmin={ctx.role === "ORG_ADMIN"}
      propertyName={ctx.assignedHotel?.name ?? hotels[0]?.name}
      organizationName={org?.name ?? ctx.organizationName}
      organizationLogo={org?.logoUrl ?? null}
    />
  );
}
