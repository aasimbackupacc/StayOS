import { prisma } from "@/lib/prisma";

let tableEnsured = false;

async function ensureFrontDeskPinTable() {
  if (tableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "front_desk_pins" (
      "userId" TEXT PRIMARY KEY,
      "pin" TEXT NOT NULL,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  tableEnsured = true;
}

export async function saveFrontDeskPin(userId: string, pin: string) {
  await ensureFrontDeskPinTable();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "front_desk_pins" ("userId", "pin", "updatedAt")
     VALUES ($1, $2, NOW())
     ON CONFLICT ("userId") DO UPDATE SET "pin" = EXCLUDED."pin", "updatedAt" = NOW()`,
    userId,
    pin
  );
}

export async function getFrontDeskPins(
  userIds: string[]
): Promise<Record<string, string>> {
  if (userIds.length === 0) return {};
  await ensureFrontDeskPinTable();
  const rows = await prisma.$queryRawUnsafe<
    Array<{ userId: string; pin: string }>
  >(
    `SELECT "userId", "pin" FROM "front_desk_pins" WHERE "userId" = ANY($1)`,
    userIds
  );
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.userId] = row.pin;
  }
  return map;
}
