import { randomUUID } from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/prisma";

type PushSubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

let pushTableEnsured = false;

async function ensurePushSubscriptionsTable() {
  if (pushTableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "push_subscriptions" (
      "id" TEXT PRIMARY KEY,
      "organizationId" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "endpoint" TEXT NOT NULL UNIQUE,
      "p256dh" TEXT NOT NULL,
      "auth" TEXT NOT NULL,
      "userAgent" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "push_subscriptions_org_idx"
    ON "push_subscriptions" ("organizationId")
  `);
  pushTableEnsured = true;
}

function getVapidConfig(): {
  publicKey: string;
  privateKey: string;
  subject: string;
} | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:no-reply@duocoresoftware.com";

  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject };
}

export async function saveAdminPushSubscription({
  organizationId,
  userId,
  endpoint,
  p256dh,
  auth,
  userAgent,
}: {
  organizationId: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}) {
  await ensurePushSubscriptionsTable();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "push_subscriptions" ("id", "organizationId", "userId", "endpoint", "p256dh", "auth", "userAgent", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
     ON CONFLICT ("endpoint") DO UPDATE SET
       "organizationId" = EXCLUDED."organizationId",
       "userId" = EXCLUDED."userId",
       "p256dh" = EXCLUDED."p256dh",
       "auth" = EXCLUDED."auth",
       "userAgent" = EXCLUDED."userAgent",
       "updatedAt" = NOW()`,
    randomUUID(),
    organizationId,
    userId,
    endpoint,
    p256dh,
    auth,
    userAgent ?? null
  );
}

export async function removePushSubscription(endpoint: string) {
  await ensurePushSubscriptionsTable();
  await prisma.$executeRawUnsafe(
    `DELETE FROM "push_subscriptions" WHERE "endpoint" = $1`,
    endpoint
  );
}

export async function sendAdminPushNotifications({
  organizationId,
  title,
  body,
  url = "/dashboard/logs",
  tag = "stayos-log",
}: {
  organizationId: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
}) {
  const vapid = getVapidConfig();
  if (!vapid) return;

  await ensurePushSubscriptionsTable();
  const subs = await prisma.$queryRawUnsafe<PushSubscriptionRow[]>(
    `SELECT "id", "endpoint", "p256dh", "auth"
     FROM "push_subscriptions"
     WHERE "organizationId" = $1`,
    organizationId
  );

  if (subs.length === 0) return;

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  const payload = JSON.stringify({
    title,
    body,
    url,
    tag,
  });

  const expiredIds: string[] = [];

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          { TTL: 60 * 60 * 4 }
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        } else {
          console.error("Web push send failed:", statusCode || err);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await prisma
      .$executeRawUnsafe(
        `DELETE FROM "push_subscriptions" WHERE "id" = ANY($1::text[])`,
        expiredIds
      )
      .catch(() => {});
  }
}
