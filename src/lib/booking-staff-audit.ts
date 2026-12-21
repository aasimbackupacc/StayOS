import { prisma } from "@/lib/prisma";

let tableEnsured = false;

async function ensureAuditTable() {
  if (tableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "booking_staff_audit" (
      "bookingId" TEXT PRIMARY KEY,
      "checkedInByName" TEXT,
      "checkedOutByName" TEXT,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  tableEnsured = true;
}

export async function recordCheckInStaff(bookingId: string, staffName: string) {
  await ensureAuditTable();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "booking_staff_audit" ("bookingId", "checkedInByName", "updatedAt")
     VALUES ($1, $2, NOW())
     ON CONFLICT ("bookingId") DO UPDATE
     SET "checkedInByName" = EXCLUDED."checkedInByName", "updatedAt" = NOW()`,
    bookingId,
    staffName
  );
}

export async function recordCheckOutStaff(
  bookingId: string,
  staffName: string
) {
  await ensureAuditTable();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "booking_staff_audit" ("bookingId", "checkedOutByName", "updatedAt")
     VALUES ($1, $2, NOW())
     ON CONFLICT ("bookingId") DO UPDATE
     SET "checkedOutByName" = EXCLUDED."checkedOutByName", "updatedAt" = NOW()`,
    bookingId,
    staffName
  );
}

export async function getBookingStaffAuditMap(
  bookingIds: string[]
): Promise<
  Record<
    string,
    { checkedInByName: string | null; checkedOutByName: string | null }
  >
> {
  if (bookingIds.length === 0) return {};
  await ensureAuditTable();
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      bookingId: string;
      checkedInByName: string | null;
      checkedOutByName: string | null;
    }>
  >(
    `SELECT "bookingId", "checkedInByName", "checkedOutByName"
     FROM "booking_staff_audit"
     WHERE "bookingId" = ANY($1)`,
    bookingIds
  );

  const map: Record<
    string,
    { checkedInByName: string | null; checkedOutByName: string | null }
  > = {};
  for (const r of rows) {
    map[r.bookingId] = {
      checkedInByName: r.checkedInByName,
      checkedOutByName: r.checkedOutByName,
    };
  }
  return map;
}
