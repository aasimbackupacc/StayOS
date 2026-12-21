import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { BYPASS_RAZORPAY_CHECKOUT, getPlanById } from "@/lib/plans";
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
    select: {
      logoUrl: true,
      subscriptionStatus: true,
      maxHotels: true,
      razorpaySubscriptionId: true,
    },
  });

  if (!BYPASS_RAZORPAY_CHECKOUT) {
    if (
      org &&
      (org.subscriptionStatus === "PAST_DUE" ||
        org.subscriptionStatus === "CANCELLED")
    ) {
      if (ctx.role === "ORG_ADMIN") {
        const plan = getPlanById(org.razorpaySubscriptionId);
        redirect(
          `/pricing?plan=${encodeURIComponent(plan?.id || "growth")}&hotels=${Math.max(1, org.maxHotels || 1)}&payment_required=1`
        );
      }
      redirect("/login");
    }
  }

  return (
    <DashboardShell
      user={{
        name: ctx.name,
        email: ctx.email,
        organizationName: ctx.organizationName,
        organizationLogo: org?.logoUrl ?? null,
        role: ctx.role,
        assignedHotel: ctx.assignedHotel,
      }}
    >
      {children}
    </DashboardShell>
  );
}
