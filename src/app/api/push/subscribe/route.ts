import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireOrgAdmin,
} from "@/lib/auth";
import {
  removePushSubscription,
  saveAdminPushSubscription,
} from "@/lib/web-push";

const subscribeSchema = z.object({
  endpoint: z.string().url("Valid push endpoint is required"),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url("Valid push endpoint is required"),
});

export async function POST(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid push subscription" },
        { status: 400 }
      );
    }

    await saveAdminPushSubscription({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      userAgent: req.headers.get("user-agent"),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to save push subscription"
    );
    return NextResponse.json({ error }, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    requireOrgAdmin(ctx);

    const body = await req.json();
    const parsed = unsubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid push endpoint" },
        { status: 400 }
      );
    }

    await removePushSubscription(parsed.data.endpoint);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to remove push subscription"
    );
    return NextResponse.json({ error }, { status });
  }
}
