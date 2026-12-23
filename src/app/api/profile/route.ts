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

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Admin name must be at least 2 characters"),
  email: z.string().email("Valid email address is required"),
  phone: z.string().trim().max(24).optional().or(z.literal("")),
  organizationName: z
    .string()
    .trim()
    .min(2, "Organization / hotel group name must be at least 2 characters"),
  organizationPhone: z.string().trim().max(24).optional().or(z.literal("")),
  gstin: z.string().trim().max(20).optional().or(z.literal("")),
  logoDataUrl: z.string().max(1_500_000).nullable().optional(),
  currentPassword: z.string().optional().or(z.literal("")),
  newPassword: z.string().optional().or(z.literal("")),
});

export async function GET() {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const [user, org] = await Promise.all([
      prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { id: true, name: true, email: true, phone: true },
      }),
      prisma.organization.findUnique({
        where: { id: ctx.organizationId },
        select: {
          name: true,
          phone: true,
          gstin: true,
          logoUrl: true,
          billingEmail: true,
        },
      }),
    ]);

    if (!user || !org) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    return NextResponse.json({
      profile: {
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        organizationName: org.name,
        organizationPhone: org.phone || "",
        gstin: org.gstin || "",
        logoDataUrl: org.logoUrl || null,
      },
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to load profile"
    );
    return NextResponse.json({ error }, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile details" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.logoDataUrl && !data.logoDataUrl.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "Invalid organization logo image format." },
        { status: 400 }
      );
    }

    const normalizedEmail = data.email.toLowerCase().trim();

    const [currentUser, emailConflict] = await Promise.all([
      prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { id: true, passwordHash: true },
      }),
      prisma.user.findFirst({
        where: { email: normalizedEmail, id: { not: ctx.userId } },
        select: { id: true },
      }),
    ]);

    if (!currentUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (emailConflict) {
      return NextResponse.json(
        { error: "Another account already uses this email address." },
        { status: 409 }
      );
    }

    let nextPasswordHash: string | undefined;
    const trimmedNewPassword = data.newPassword?.trim() || "";
    if (trimmedNewPassword) {
      if (trimmedNewPassword.length < 4) {
        return NextResponse.json(
          { error: "New password must be at least 4 characters (4-digit PIN allowed)." },
          { status: 400 }
        );
      }
      if (!data.currentPassword) {
        return NextResponse.json(
          { error: "Enter your current password to set a new password." },
          { status: 400 }
        );
      }
      const matches = await bcrypt.compare(
        data.currentPassword,
        currentUser.passwordHash
      );
      if (!matches) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 400 }
        );
      }
      nextPasswordHash = await bcrypt.hash(trimmedNewPassword, 12);
    }

    const cleanGstin = data.gstin?.trim().toUpperCase() || null;

    const [, updatedOrg] = await prisma.$transaction([
      prisma.user.update({
        where: { id: ctx.userId },
        data: {
          name: data.name.trim(),
          email: normalizedEmail,
          phone: data.phone?.trim() || null,
          ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
        },
      }),
      prisma.organization.update({
        where: { id: ctx.organizationId },
        data: {
          name: data.organizationName.trim(),
          billingEmail: normalizedEmail,
          phone: data.organizationPhone?.trim() || null,
          gstin: cleanGstin,
          ...(data.logoDataUrl !== undefined
            ? { logoUrl: data.logoDataUrl || null }
            : {}),
        },
        select: { logoUrl: true },
      }),
    ]);

    publishOrgEvent(ctx.organizationId, null, "team:updated");

    return NextResponse.json({
      ok: true,
      profile: {
        name: data.name.trim(),
        email: normalizedEmail,
        phone: data.phone?.trim() || "",
        organizationName: data.organizationName.trim(),
        organizationPhone: data.organizationPhone?.trim() || "",
        gstin: cleanGstin || "",
        logoDataUrl: updatedOrg.logoUrl || null,
      },
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to update profile"
    );
    return NextResponse.json({ error }, { status });
  }
}
