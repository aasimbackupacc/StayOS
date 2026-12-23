import { cache } from "react";
import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  clearFailedLogins,
  isLoginRateLimited,
  recordFailedLogin,
} from "@/lib/login-rate-limit";
import { isSuperAdminEmail } from "@/lib/superadmin";
import type { MemberRole } from "@prisma/client";

class RateLimitedError extends CredentialsSignin {
  code = "RATE_LIMITED";
}

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      organizationId: string;
      organizationName: string;
      role: MemberRole;
      hotelId: string | null;
      isSuperAdmin: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    organizationId: string;
    organizationName: string;
    role: MemberRole;
    hotelId: string | null;
    isSuperAdmin: boolean;
  }
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const email = parsed.data.email.toLowerCase().trim();
        if (isLoginRateLimited(email)) {
          throw new RateLimitedError();
        }

        const user = await prisma.user.findUnique({
          where: { email },
          include: {
            memberships: {
              include: {
                organization: {
                  select: { id: true, name: true },
                },
              },
              orderBy: { createdAt: "asc" },
              take: 1,
            },
          },
        });

        if (!user || !user.isActive) {
          recordFailedLogin(email);
          return null;
        }

        const isValid = await bcrypt.compare(
          parsed.data.password,
          user.passwordHash
        );
        if (!isValid) {
          recordFailedLogin(email);
          return null;
        }

        clearFailedLogins(email);

        const primaryMembership = user.memberships[0];
        if (!primaryMembership) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          organizationId: primaryMembership.organizationId,
          organizationName: primaryMembership.organization.name,
          role: primaryMembership.role,
          hotelId: primaryMembership.hotelId,
          isSuperAdmin: isSuperAdminEmail(user.email),
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.organizationId = user.organizationId;
        token.organizationName = user.organizationName;
        token.role = user.role;
        token.hotelId = user.hotelId;
        token.isSuperAdmin = user.isSuperAdmin;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.organizationId = token.organizationId as string;
        session.user.organizationName = token.organizationName as string;
        session.user.role = token.role as MemberRole;
        session.user.hotelId = (token.hotelId as string | null) ?? null;
        session.user.isSuperAdmin = Boolean(token.isSuperAdmin);
      }
      return session;
    },
  },
});

export type AssignedHotelSummary = {
  id: string;
  name: string;
  code: string;
  city: string;
};

export type SessionContext = {
  userId: string;
  name: string;
  email: string;
  organizationId: string;
  organizationName: string;
  role: MemberRole;
  hotelId: string | null;
  assignedHotel: AssignedHotelSummary | null;
};

export const getSessionContext = cache(
  async (): Promise<SessionContext | null> => {
    const session = await auth();
    if (!session?.user?.id || !session.user.organizationId) {
      return null;
    }

    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: session.user.organizationId,
          userId: session.user.id,
        },
      },
      include: {
        user: { select: { name: true, email: true, isActive: true } },
        organization: { select: { name: true } },
        hotel: { select: { id: true, name: true, code: true, city: true } },
      },
    });

    if (!membership || !membership.user.isActive) {
      return null;
    }

    // Non-admin roles must always be scoped to their assigned hotelId (never org-wide).
    const scopedHotelId =
      membership.role === "ORG_ADMIN" ? null : membership.hotelId;

    return {
      userId: session.user.id,
      name: membership.user.name,
      email: membership.user.email,
      organizationId: membership.organizationId,
      organizationName: membership.organization.name,
      role: membership.role,
      hotelId: scopedHotelId,
      assignedHotel: scopedHotelId ? membership.hotel : null,
    };
  }
);

export async function getRequiredSessionContext(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) {
    throw new Error("UNAUTHORIZED");
  }
  return ctx;
}

export function requireOrgAdmin(ctx: SessionContext): void {
  if (ctx.role !== "ORG_ADMIN") {
    throw new Error("FORBIDDEN");
  }
}

export function requireRoles(
  ctx: SessionContext,
  allowedRoles: MemberRole[]
): void {
  if (!allowedRoles.includes(ctx.role)) {
    throw new Error("FORBIDDEN");
  }
}

export function getScopedHotelFilter(
  ctx: SessionContext,
  requestedHotelId?: string | null
): { organizationId: string; id?: string } {
  if (ctx.role === "ORG_ADMIN") {
    return {
      organizationId: ctx.organizationId,
      ...(requestedHotelId ? { id: requestedHotelId } : {}),
    };
  }

  if (!ctx.hotelId) {
    throw new Error("NO_HOTEL_ASSIGNED");
  }

  if (requestedHotelId && requestedHotelId !== ctx.hotelId) {
    throw new Error("FORBIDDEN");
  }

  return {
    organizationId: ctx.organizationId,
    id: ctx.hotelId,
  };
}

export async function assertHotelAccess(
  ctx: SessionContext,
  targetHotelId: string
) {
  if (ctx.role !== "ORG_ADMIN") {
    if (!ctx.hotelId) {
      throw new Error("NO_HOTEL_ASSIGNED");
    }
    if (ctx.hotelId !== targetHotelId) {
      throw new Error("FORBIDDEN");
    }
  }

  const hotel = await prisma.hotel.findFirst({
    where: {
      id: targetHotelId,
      organizationId: ctx.organizationId,
    },
  });

  if (!hotel) {
    throw new Error("HOTEL_NOT_FOUND");
  }

  return hotel;
}

export function getErrorStatusAndMessage(
  err: unknown,
  fallbackMessage: string
): { status: number; error: string } {
  const msg = err instanceof Error ? err.message : fallbackMessage;

  switch (msg) {
    case "UNAUTHORIZED":
      return { status: 401, error: "Authentication required" };
    case "FORBIDDEN":
      return {
        status: 403,
        error: "You do not have permission to access this resource",
      };
    case "NO_HOTEL_ASSIGNED":
      return {
        status: 403,
        error:
          "No hotel is assigned to this login. Contact your Organization Admin.",
      };
    case "HOTEL_NOT_FOUND":
      return { status: 404, error: "Hotel not found" };
    case "ROOM_NOT_FOUND":
      return { status: 404, error: "Room not found" };
    case "ROOM_NOT_AVAILABLE":
      return {
        status: 409,
        error: "Room is not available for immediate check-in",
      };
    case "BOOKING_NOT_FOUND":
      return { status: 404, error: "Booking not found" };
    default:
      return { status: 500, error: msg || fallbackMessage };
  }
}
