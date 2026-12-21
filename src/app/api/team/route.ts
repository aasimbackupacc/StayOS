import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import { BYPASS_RAZORPAY_CHECKOUT } from "@/lib/plans";
import { getFrontDeskPins, saveFrontDeskPin } from "@/lib/front-desk-pin";
import { prisma } from "@/lib/prisma";
import { publishOrgEvent } from "@/lib/realtime";

const PIN_REGEX = /^\d{4}$/;

const createMemberSchema = z.object({
  mode: z.literal("single").optional(),
  name: z.string().trim().min(2, "Staff name must be at least 2 characters"),
  email: z.string().email("Valid email is required"),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 digits")
    .max(24)
    .optional()
    .or(z.literal("")),
  password: z
    .string()
    .regex(PIN_REGEX, "Front Desk PIN must be a 4-digit number (0-9)"),
  hotelId: z.string().min(1, "Please select a hotel for this Front Desk login"),
});

const batchMemberItemSchema = z.object({
  name: z.string().trim().min(2, "Each staff name must be at least 2 characters"),
  email: z.string().email("Every entry must have a valid email"),
  phone: z
    .string()
    .trim()
    .min(7, "Every phone number must be at least 7 digits")
    .max(24)
    .optional()
    .or(z.literal("")),
  password: z
    .string()
    .regex(PIN_REGEX, "Every Front Desk PIN must be a 4-digit number (0-9)"),
});

const batchCreateSchema = z.object({
  mode: z.literal("batch"),
  hotelId: z.string().min(1, "Please select a hotel for these logins"),
  members: z
    .array(batchMemberItemSchema)
    .min(1, "Add at least one Front Desk login")
    .max(20, "You can add up to 20 logins per batch"),
});

const updateMemberSchema = z.object({
  memberId: z.string().min(1),
  name: z.string().trim().min(2).optional(),
  phone: z.string().trim().max(24).nullable().optional(),
  password: z
    .string()
    .regex(PIN_REGEX, "Front Desk PIN must be a 4-digit number (0-9)")
    .optional(),
  hotelId: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});

const deleteMemberSchema = z.object({
  memberId: z.string().min(1),
});

const MEMBER_INCLUDE = {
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
};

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
        where: { organizationId: ctx.organizationId, role: "FRONT_DESK" },
        include: MEMBER_INCLUDE,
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

    return NextResponse.json({ org, members: membersWithPins });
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

    const org = await prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      select: { subscriptionStatus: true },
    });

    if (
      !BYPASS_RAZORPAY_CHECKOUT &&
      org &&
      (org.subscriptionStatus === "PAST_DUE" ||
        org.subscriptionStatus === "CANCELLED")
    ) {
      return NextResponse.json(
        {
          error:
            "Complete your selected plan payment via Razorpay before adding Front Desk logins.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();

    if (body?.mode === "batch") {
      const parsed = batchCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid batch login data" },
          { status: 400 }
        );
      }

      const hotel = await prisma.hotel.findFirst({
        where: { id: parsed.data.hotelId, organizationId: ctx.organizationId },
        select: { id: true, name: true },
      });
      if (!hotel) {
        return NextResponse.json(
          { error: "Selected hotel does not belong to your organization" },
          { status: 400 }
        );
      }

      const normalized = parsed.data.members.map((m) => ({
        name: m.name.trim(),
        email: m.email.toLowerCase().trim(),
        phone: m.phone?.trim() || null,
        password: m.password,
      }));

      const seenEmails = new Set<string>();
      for (const item of normalized) {
        if (seenEmails.has(item.email)) {
          return NextResponse.json(
            { error: `Duplicate email in form: ${item.email}` },
            { status: 400 }
          );
        }
        seenEmails.add(item.email);
      }

      const existingUsers = await prisma.user.findMany({
        where: { email: { in: Array.from(seenEmails) } },
        select: { email: true },
      });
      if (existingUsers.length > 0) {
        return NextResponse.json(
          { error: `Account already exists for ${existingUsers[0].email}` },
          { status: 409 }
        );
      }

      const passwordHashes = await Promise.all(
        normalized.map((item) => bcrypt.hash(item.password, 12))
      );

      const createdMembers = await prisma.$transaction(async (tx) => {
        const list = [];
        for (let i = 0; i < normalized.length; i++) {
          const item = normalized[i];
          const user = await tx.user.create({
            data: {
              name: item.name,
              email: item.email,
              phone: item.phone,
              passwordHash: passwordHashes[i],
            },
          });
          const member = await tx.organizationMember.create({
            data: {
              organizationId: ctx.organizationId,
              userId: user.id,
              role: "FRONT_DESK",
              hotelId: hotel.id,
            },
            include: MEMBER_INCLUDE,
          });
          list.push(member);
        }
        return list;
      });

      await Promise.all(
        createdMembers.map((m, i) =>
          saveFrontDeskPin(m.user.id, normalized[i].password)
        )
      );

      publishOrgEvent(ctx.organizationId, hotel.id, "team:updated");

      return NextResponse.json(
        {
          members: createdMembers,
          createdCount: createdMembers.length,
          hotelName: hotel.name,
        },
        { status: 201 }
      );
    }

    const parsed = createMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member data" },
        { status: 400 }
      );
    }

    const hotel = await prisma.hotel.findFirst({
      where: {
        id: parsed.data.hotelId.trim(),
        organizationId: ctx.organizationId,
      },
      select: { id: true },
    });
    if (!hotel) {
      return NextResponse.json(
        { error: "Selected hotel does not belong to your organization" },
        { status: 400 }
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
          phone: parsed.data.phone?.trim() || null,
          passwordHash,
        },
      });

      return tx.organizationMember.create({
        data: {
          organizationId: ctx.organizationId,
          userId: user.id,
          role: "FRONT_DESK",
          hotelId: hotel.id,
        },
        include: MEMBER_INCLUDE,
      });
    });

    await saveFrontDeskPin(member.user.id, parsed.data.password);

    publishOrgEvent(ctx.organizationId, hotel.id, "team:updated");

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
        role: "FRONT_DESK",
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Front Desk login not found" },
        { status: 404 }
      );
    }

    const nextHotelId = parsed.data.hotelId?.trim() || existing.hotelId;
    if (!nextHotelId) {
      return NextResponse.json(
        { error: "Front Desk logins must be assigned to a hotel." },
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

    const newPasswordHash = parsed.data.password
      ? await bcrypt.hash(parsed.data.password, 12)
      : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      if (
        parsed.data.isActive !== undefined ||
        parsed.data.name !== undefined ||
        parsed.data.phone !== undefined ||
        newPasswordHash !== undefined
      ) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(parsed.data.isActive !== undefined
              ? { isActive: parsed.data.isActive }
              : {}),
            ...(parsed.data.name !== undefined
              ? { name: parsed.data.name.trim() }
              : {}),
            ...(parsed.data.phone !== undefined
              ? { phone: parsed.data.phone?.trim() || null }
              : {}),
            ...(newPasswordHash ? { passwordHash: newPasswordHash } : {}),
          },
        });
      }

      return tx.organizationMember.update({
        where: { id: existing.id },
        data: { hotelId: nextHotelId },
        include: MEMBER_INCLUDE,
      });
    });

    if (parsed.data.password) {
      await saveFrontDeskPin(existing.userId, parsed.data.password);
    }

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

export async function DELETE(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = deleteMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Member ID is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.organizationMember.findFirst({
      where: {
        id: parsed.data.memberId,
        organizationId: ctx.organizationId,
        role: "FRONT_DESK",
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Front Desk login not found" },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.organizationMember.delete({ where: { id: existing.id } });
      const remainingMemberships = await tx.organizationMember.count({
        where: { userId: existing.userId },
      });
      if (remainingMemberships === 0) {
        await tx.user.delete({ where: { id: existing.userId } });
      }
    });

    publishOrgEvent(ctx.organizationId, existing.hotelId, "team:updated");

    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to delete login"
    );
    return NextResponse.json({ error }, { status });
  }
}
