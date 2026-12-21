import { NextResponse } from "next/server";
import { z } from "zod";
import { getErrorStatusAndMessage, getRequiredSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getSuperAdminOrganizations,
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
