import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DashboardShell } from "@/components/DashboardShell";

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect("/login");
  }

  const org = await prisma.organization.findUnique({
    where: { id: ctx.organizationId },
    select: { subscriptionStatus: true, planCode: true, maxHotels: true },
  });

  if (
    org &&
    (org.subscriptionStatus === "PAST_DUE" ||
      org.subscriptionStatus === "CANCELLED")
  ) {
    if (ctx.role === "ORG_ADMIN") {
      redirect(
        `/pricing?plan=${encodeURIComponent(org.planCode || "growth")}&hotels=${Math.max(1, org.maxHotels || 1)}&payment_required=1`
      );
    }
    redirect("/login");
  }

  return (
    <DashboardShell
      user={{
        name: ctx.name,
        email: ctx.email,
        organizationName: ctx.organizationName,
        role: ctx.role,
        assignedHotel: ctx.assignedHotel,
      }}
    >
      {children}
    </DashboardShell>
  );
}
