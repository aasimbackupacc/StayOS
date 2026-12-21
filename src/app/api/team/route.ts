import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

const createMemberSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["ORG_ADMIN", "HOTEL_MANAGER", "FRONT_DESK"]),
  hotelId: z.string().nullable().optional(),
});

const updateMemberSchema = z.object({
  memberId: z.string().min(1),
  role: z.enum(["ORG_ADMIN", "HOTEL_MANAGER", "FRONT_DESK"]).optional(),
  hotelId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const [org, members] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: ctx.organizationId },
        select: { maxLogins: true, maxHotels: true, subscriptionStatus: true },
      }),
      prisma.organizationMember.findMany({
        where: { organizationId: ctx.organizationId },
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true } },
          hotel: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return NextResponse.json({ org, members });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to load team"
    );
    return NextResponse.json({ error }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = createMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member data" },
        { status: 400 }
      );
    }

    const assignedHotelId =
      parsed.data.role === "ORG_ADMIN" ? null : parsed.data.hotelId?.trim() || null;

    if (parsed.data.role !== "ORG_ADMIN") {
      if (!assignedHotelId) {
        return NextResponse.json(
          {
            error:
              "Please assign a specific hotel for Front Desk or Hotel Manager logins.",
          },
          { status: 400 }
        );
      }

      const hotel = await prisma.hotel.findFirst({
        where: { id: assignedHotelId, organizationId: ctx.organizationId },
        select: { id: true },
      });
      if (!hotel) {
        return NextResponse.json(
          { error: "Selected hotel does not belong to your organization" },
          { status: 400 }
        );
      }
    }

    const [org, currentLogins] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: ctx.organizationId },
        select: { maxLogins: true, subscriptionStatus: true },
      }),
      prisma.organizationMember.count({
        where: { organizationId: ctx.organizationId },
      }),
    ]);

    if (
      org &&
      (org.subscriptionStatus === "PAST_DUE" ||
        org.subscriptionStatus === "CANCELLED")
    ) {
      return NextResponse.json(
        {
          error:
            "Complete your selected plan payment via Razorpay before adding staff logins.",
        },
        { status: 403 }
      );
    }

    // Primary ORG_ADMIN owner seat does not consume per-hotel staff login allocation.
    const usedStaffLogins = Math.max(0, currentLogins - 1);
    if (org && usedStaffLogins >= org.maxLogins) {
      return NextResponse.json(
        {
          error: `Login quota reached (${usedStaffLogins}/${org.maxLogins}). Each hotel plan includes 1 login per hotel—upgrade hotels on the Pricing page.`,
        },
        { status: 403 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "User with this email already exists" },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);

    const member = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: parsed.data.name.trim(),
          email,
          passwordHash,
        },
      });

      return tx.organizationMember.create({
        data: {
          organizationId: ctx.organizationId,
          userId: user.id,
          role: parsed.data.role,
          hotelId: assignedHotelId,
        },
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true } },
          hotel: { select: { id: true, name: true, code: true } },
        },
      });
    });

    publishOrgEvent(ctx.organizationId, assignedHotelId, "team:updated");

    return NextResponse.json({ member }, { status: 201 });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to add member"
    );
    return NextResponse.json({ error }, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = updateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const existing = await prisma.organizationMember.findFirst({
      where: {
        id: parsed.data.memberId,
        organizationId: ctx.organizationId,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    if (
      existing.userId === ctx.userId &&
      ((parsed.data.role && parsed.data.role !== "ORG_ADMIN") ||
        parsed.data.isActive === false)
    ) {
      return NextResponse.json(
        { error: "You cannot demote or deactivate your own admin account." },
        { status: 400 }
      );
    }

    const nextRole = parsed.data.role ?? existing.role;
    const nextHotelId =
      nextRole === "ORG_ADMIN"
        ? null
        : parsed.data.hotelId !== undefined
          ? parsed.data.hotelId?.trim() || null
          : existing.hotelId;

    if (nextRole !== "ORG_ADMIN") {
      if (!nextHotelId) {
        return NextResponse.json(
          {
            error:
              "Front Desk and Hotel Manager logins must be assigned to a specific hotel.",
          },
          { status: 400 }
        );
      }

      const hotel = await prisma.hotel.findFirst({
        where: { id: nextHotelId, organizationId: ctx.organizationId },
        select: { id: true },
      });
      if (!hotel) {
        return NextResponse.json(
          { error: "Selected hotel does not belong to your organization" },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.isActive !== undefined) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { isActive: parsed.data.isActive },
        });
      }

      return tx.organizationMember.update({
        where: { id: existing.id },
        data: {
          role: nextRole,
          hotelId: nextHotelId,
        },
        include: {
          user: { select: { id: true, name: true, email: true, isActive: true } },
          hotel: { select: { id: true, name: true, code: true } },
        },
      });
    });

    publishOrgEvent(ctx.organizationId, nextHotelId, "team:updated");

    return NextResponse.json({ member: updated });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to update member"
    );
    return NextResponse.json({ error }, { status });
  }
}
