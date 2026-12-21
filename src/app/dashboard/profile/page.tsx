import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminProfileClient } from "@/components/AdminProfileClient";

export const instant = false;

export default async function AdminProfilePage() {
  const ctx = await getSessionContext();
  if (!ctx) return null;

  if (ctx.role !== "ORG_ADMIN") {
    redirect("/dashboard");
  }

  const [user, org] = await Promise.all([
    prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { name: true, email: true, phone: true },
    }),
    prisma.organization.findUnique({
      where: { id: ctx.organizationId },
      select: { name: true, phone: true, gstin: true, logoUrl: true },
    }),
  ]);

  return (
    <AdminProfileClient
      initialProfile={{
        name: user?.name ?? ctx.name,
        email: user?.email ?? ctx.email,
        phone: user?.phone ?? "",
        organizationName: org?.name ?? ctx.organizationName,
        organizationPhone: org?.phone ?? "",
        gstin: org?.gstin ?? "",
        logoDataUrl: org?.logoUrl ?? null,
      }}
    />
  );
}
