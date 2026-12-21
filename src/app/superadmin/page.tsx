import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import {
  getSuperAdminOrganizations,
  isSuperAdminEmail,
} from "@/lib/superadmin";
import { SuperAdminClient } from "@/components/SuperAdminClient";

export const instant = false;

export default async function SuperAdminPage() {
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect("/login");
  }

  if (!isSuperAdminEmail(ctx.email)) {
    redirect(ctx.role === "ORG_ADMIN" ? "/dashboard/reports" : "/dashboard");
  }

  const organizations = await getSuperAdminOrganizations();

  return (
    <SuperAdminClient
      superAdmin={{ name: ctx.name, email: ctx.email }}
      initialOrganizations={organizations}
    />
  );
}
