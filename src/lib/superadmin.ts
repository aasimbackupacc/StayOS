import type { SessionContext } from "@/lib/auth";
import { getPlanById } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const raw = process.env.SUPERADMIN_EMAILS || "";
  const allowed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (allowed.length === 0) {
    return process.env.NODE_ENV !== "production";
  }

  return allowed.includes(email.toLowerCase().trim());
}

export function requireSuperAdmin(ctx: SessionContext) {
  if (!isSuperAdminEmail(ctx.email)) {
    throw new Error("FORBIDDEN");
  }
}

export async function getSuperAdminOrganizations() {
  const organizations = await prisma.organization.findMany({
    include: {
      hotels: {
        include: {
          rooms: { select: { status: true } },
          invoices: { select: { totalAmount: true } },
          _count: {
            select: { rooms: true, bookings: true, members: true },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      _count: {
        select: { hotels: true, members: true, bookings: true },
      },
      members: {
        select: {
          user: {
            select: { email: true },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return organizations.map((org) => {
    const plan = getPlanById(org.razorpaySubscriptionId);
    const totalRooms = org.hotels.reduce((sum, h) => sum + h._count.rooms, 0);
    const occupiedRooms = org.hotels.reduce(
      (sum, h) =>
        sum + h.rooms.filter((r) => r.status === "OCCUPIED").length,
      0
    );
    const totalRevenue = org.hotels.reduce(
      (sum, h) =>
        sum + h.invoices.reduce((s, inv) => s + Number(inv.totalAmount), 0),
      0
    );

    return {
      id: org.id,
      name: org.name,
      logoUrl: org.logoUrl ?? null,
      billingEmail: org.billingEmail,
      phone: org.phone,
      gstin: org.gstin,
      planName: plan?.name ?? org.planType,
      subscriptionStatus: org.subscriptionStatus,
      maxHotels: org.maxHotels,
      maxLogins: org.maxLogins,
      totalRooms,
      occupiedRooms,
      totalRevenue,
      totalBookings: org._count.bookings,
      totalMembers: org._count.members,
      isProtectedSuperAdminOrg: org.members.some((m) =>
        isSuperAdminEmail(m.user.email)
      ),
      currentPeriodEnd: org.currentPeriodEnd?.toISOString() ?? null,
      createdAt: org.createdAt.toISOString(),
      hotels: org.hotels.map((h) => ({
        id: h.id,
        name: h.name,
        logoDataUrl: h.address?.startsWith("data:image/") ? h.address : null,
        roomsCount: h._count.rooms,
        occupiedCount: h.rooms.filter((r) => r.status === "OCCUPIED").length,
        bookingsCount: h._count.bookings,
        loginsCount: h._count.members,
        revenue: h.invoices.reduce((s, inv) => s + Number(inv.totalAmount), 0),
      })),
    };
  });
}
