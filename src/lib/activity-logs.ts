import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { sendAdminPushNotifications } from "@/lib/web-push";

export type FrontDeskActionType =
  | "CHECK_IN"
  | "PENDING_CHECKIN"
  | "RESERVATION"
  | "CHECK_OUT"
  | "ROOM_SHIFT"
  | "CHARGE_ADDED"
  | "CHARGE_UPDATED"
  | "CHARGE_DELETED"
  | "ROOM_STATUS";

export interface FrontDeskActivityInput {
  organizationId: string;
  hotelId: string;
  bookingId?: string | null;
  actionType: FrontDeskActionType;
  actionLabel: string;
  details?: string | null;
  roomNumber?: string | null;
  guestName?: string | null;
  performedById?: string | null;
  performedByName: string;
  performedByRole: string;
}

export interface FrontDeskActivityRow {
  id: string;
  hotelId: string;
  hotelName: string;
  bookingId: string | null;
  actionType: string;
  actionLabel: string;
  details: string | null;
  roomNumber: string | null;
  guestName: string | null;
  performedByName: string;
  performedByRole: string;
  createdAt: Date;
}

let tableEnsured = false;

async function ensureActivityLogsTable() {
  if (tableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "front_desk_activity_logs" (
      "id" TEXT PRIMARY KEY,
      "organizationId" TEXT NOT NULL,
      "hotelId" TEXT NOT NULL,
      "bookingId" TEXT,
      "actionType" TEXT NOT NULL,
      "actionLabel" TEXT NOT NULL,
      "details" TEXT,
      "roomNumber" TEXT,
      "guestName" TEXT,
      "performedById" TEXT,
      "performedByName" TEXT NOT NULL,
      "performedByRole" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "front_desk_activity_logs_org_idx"
    ON "front_desk_activity_logs" ("organizationId", "hotelId", "createdAt" DESC)
  `);
  tableEnsured = true;
}

export async function recordFrontDeskActivity(
  input: FrontDeskActivityInput
): Promise<void> {
  try {
    await ensureActivityLogsTable();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "front_desk_activity_logs"
       ("id", "organizationId", "hotelId", "bookingId", "actionType", "actionLabel", "details", "roomNumber", "guestName", "performedById", "performedByName", "performedByRole", "createdAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())`,
      randomUUID(),
      input.organizationId,
      input.hotelId,
      input.bookingId ?? null,
      input.actionType,
      input.actionLabel,
      input.details ?? null,
      input.roomNumber ?? null,
      input.guestName ?? null,
      input.performedById ?? null,
      input.performedByName,
      input.performedByRole
    );

    const hotel = await prisma.hotel.findUnique({
      where: { id: input.hotelId },
      select: { name: true },
    });

    const title = `${input.actionLabel}${
      input.roomNumber ? ` • Room ${input.roomNumber}` : ""
    }`;
    const body = `${hotel?.name || "Front Desk"}: ${input.performedByName}${
      input.guestName ? ` — ${input.guestName}` : ""
    }${input.details ? ` (${input.details})` : ""}`;

    await sendAdminPushNotifications({
      organizationId: input.organizationId,
      title,
      body,
      url: "/dashboard/logs",
      tag: `stayos-log-${input.actionType}`,
    });
  } catch (err) {
    console.error("Failed to record front desk activity log:", err);
  }
}

export async function getFrontDeskActivityLogs(params: {
  organizationId: string;
  hotelId?: string | null;
  sinceDate?: Date;
  untilDate?: Date;
  limit?: number;
}): Promise<FrontDeskActivityRow[]> {
  await ensureActivityLogsTable();
  const limit = params.limit ?? 300;

  const conditions: string[] = [`l."organizationId" = $1`];
  const values: unknown[] = [params.organizationId];

  if (params.hotelId) {
    values.push(params.hotelId);
    conditions.push(`l."hotelId" = $${values.length}`);
  }
  if (params.sinceDate) {
    values.push(params.sinceDate);
    conditions.push(`l."createdAt" >= $${values.length}`);
  }
  if (params.untilDate) {
    values.push(params.untilDate);
    conditions.push(`l."createdAt" <= $${values.length}`);
  }

  values.push(limit);
  const query = `
    SELECT
      l."id",
      l."hotelId",
      COALESCE(h."name", 'Hotel') AS "hotelName",
      l."bookingId",
      l."actionType",
      l."actionLabel",
      l."details",
      l."roomNumber",
      l."guestName",
      l."performedByName",
      l."performedByRole",
      l."createdAt"
    FROM "front_desk_activity_logs" l
    LEFT JOIN "Hotel" h ON h."id" = l."hotelId"
    WHERE ${conditions.join(" AND ")}
    ORDER BY l."createdAt" DESC
    LIMIT $${values.length}
  `;

  return prisma.$queryRawUnsafe<FrontDeskActivityRow[]>(query, ...values);
}
