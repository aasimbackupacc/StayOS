import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

/**
 * Redirects already-authenticated users (Org Admin, Front Desk, Hotel Manager, Super Admin)
 * straight to their dashboard when reopening the PWA or visiting `/` or `/login`.
 */
export async function proxy(request: NextRequest) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    return NextResponse.next();
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttps =
    forwardedProto === "https" || request.nextUrl.protocol === "https:";

  let token = await getToken({
    req: request,
    secret,
    secureCookie: isHttps,
  });

  if (!token) {
    token = await getToken({
      req: request,
      secret,
      secureCookie: !isHttps,
    });
  }

  if (!token?.id) {
    return NextResponse.next();
  }

  const target = token.isSuperAdmin
    ? "/superadmin"
    : token.role === "ORG_ADMIN"
      ? "/dashboard/reports"
      : "/dashboard";

  return NextResponse.redirect(new URL(target, request.url));
}

export const config = {
  matcher: ["/", "/login"],
};
