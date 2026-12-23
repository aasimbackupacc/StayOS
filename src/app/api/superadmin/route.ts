import { NextResponse } from "next/server";
import { z } from "zod";
import { getErrorStatusAndMessage, getRequiredSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getSuperAdminOrganizations,
  isSuperAdminEmail,
  requireSuperAdmin,
} from "@/lib/superadmin";

export async function GET() {
  try {
    const ctx = await getRequiredSessionContext();
    requireSuperAdmin(ctx);

    const organizations = await getSuperAdminOrganizations();
    return NextResponse.json({ organizations });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to load superadmin overview"
    );
    return NextResponse.json({ error }, { status });
  }
}

const patchOrgSchema = z.object({
  organizationId: z.string().min(1),
  subscriptionStatus: z
    .enum(["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED"])
    .optional(),
  maxHotels: z.coerce.number().int().min(1).max(500).optional(),
});

export async function PATCH(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireSuperAdmin(ctx);

    const body = await req.json();
    const parsed = patchOrgSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const updated = await prisma.organization.update({
      where: { id: parsed.data.organizationId },
      data: {
        ...(parsed.data.subscriptionStatus
          ? { subscriptionStatus: parsed.data.subscriptionStatus }
          : {}),
        ...(parsed.data.maxHotels !== undefined
          ? {
              maxHotels: parsed.data.maxHotels,
              maxLogins: parsed.data.maxHotels,
            }
          : {}),
      },
      select: {
        id: true,
        subscriptionStatus: true,
        maxHotels: true,
        maxLogins: true,
      },
    });

    return NextResponse.json({ ok: true, organization: updated });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to update organization"
    );
    return NextResponse.json({ error }, { status });
  }
}

const deleteOrgSchema = z.object({
  organizationId: z.string().min(1),
});

export async function DELETE(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireSuperAdmin(ctx);

    const body = await req.json();
    const parsed = deleteOrgSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid delete payload" },
        { status: 400 }
      );
    }

    const { organizationId } = parsed.data;

    if (organizationId === ctx.organizationId) {
      return NextResponse.json(
        { error: "Cannot delete your active Super Admin organization." },
        { status: 400 }
      );
    }

    const targetOrg = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        members: {
          select: {
            userId: true,
            user: {
              select: { email: true },
            },
          },
        },
      },
    });

    if (!targetOrg) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 }
      );
    }

    if (targetOrg.members.some((m) => isSuperAdminEmail(m.user.email))) {
      return NextResponse.json(
        { error: "Cannot delete an organization linked to a Super Admin account." },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      // Remove dependent records explicitly so Restrict foreign keys (Room, Guest, Booking) never block deletion.
      await tx.invoice.deleteMany({ where: { organizationId } });
      await tx.extraCharge.deleteMany({
        where: { booking: { organizationId } },
      });
      await tx.booking.deleteMany({ where: { organizationId } });
      await tx.guest.deleteMany({ where: { organizationId } });
      await tx.room.deleteMany({ where: { hotel: { organizationId } } });
      await tx.hotel.deleteMany({ where: { organizationId } });
      await tx.paymentTransaction.deleteMany({ where: { organizationId } });
      await tx.organizationMember.deleteMany({ where: { organizationId } });
      await tx.organization.delete({ where: { id: organizationId } });

      const memberUserIds = Array.from(
        new Set(targetOrg.members.map((m) => m.userId))
      );
      if (memberUserIds.length > 0) {
        const users = await tx.user.findMany({
          where: { id: { in: memberUserIds } },
          select: {
            id: true,
            email: true,
            _count: { select: { memberships: true } },
          },
        });
        const orphanUserIds = users
          .filter(
            (u) => u._count.memberships === 0 && !isSuperAdminEmail(u.email)
          )
          .map((u) => u.id);

        if (orphanUserIds.length > 0) {
          await tx.user.deleteMany({ where: { id: { in: orphanUserIds } } });
        }
      }
    });

    return NextResponse.json({
      ok: true,
      deletedOrganizationId: targetOrg.id,
      deletedOrganizationName: targetOrg.name,
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to delete organization"
    );
    return NextResponse.json({ error }, { status });
  }
}
