import { NextResponse } from "next/server";
import {
  getErrorStatusAndMessage,
  getRequiredSessionContext,
  requireRoles,
} from "@/lib/auth";
import { getFrontDeskActivityLogs } from "@/lib/activity-logs";

export async function GET() {
  try {
    const ctx = await getRequiredSessionContext();
    requireRoles(ctx, ["ORG_ADMIN"]);

    const rows = await getFrontDeskActivityLogs({
      organizationId: ctx.organizationId,
      limit: 25,
    });

    const notifications = rows.map((row) => ({
      id: row.id,
      hotelId: row.hotelId,
      hotelName: row.hotelName,
      bookingId: row.bookingId,
      actionType: row.actionType,
      actionLabel: row.actionLabel,
      details: row.details,
      roomNumber: row.roomNumber,
      guestName: row.guestName,
      performedByName: row.performedByName,
      performedByRole: row.performedByRole,
      createdAt: new Date(row.createdAt).toISOString(),
    }));

    return NextResponse.json({
      notifications,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to load admin log notifications"
    );
    return NextResponse.json({ error }, { status });
  }
}
