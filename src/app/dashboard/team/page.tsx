import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { getFrontDeskPins } from "@/lib/front-desk-pin";
import { prisma } from "@/lib/prisma";
import { TeamClient } from "@/components/TeamClient";

export const instant = false;

export default async function TeamPage() {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  if (ctx.role !== "ORG_ADMIN") {
    redirect("/dashboard");
  }

  const [org, members, hotels] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      select: { maxLogins: true, maxHotels: true, subscriptionStatus: true },
    }),
    prisma.organizationMember.findMany({
      where: { organizationId: ctx.organizationId, role: "FRONT_DESK" },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isActive: true,
          },
        },
        hotel: { select: { id: true, name: true, code: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.hotel.findMany({
      where: { organizationId: ctx.organizationId },
      select: { id: true, name: true, code: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const pins = await getFrontDeskPins(members.map((m) => m.user.id));
  const membersWithPins = members.map((m) => ({
    ...m,
    user: {
      ...m.user,
      pin: pins[m.user.id] ?? null,
    },
  }));

  return (
    <TeamClient
      initialMembers={membersWithPins}
      initialHotels={hotels}
      initialOrg={org}
    />
  );
}
