import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";
import { cookies } from "next/headers";

import { getAdminAuth } from "@/lib/firebase-admin";

export const ADMIN_SESSION_COOKIE = "chalte_admin_session";
export const ADMIN_SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000;

export type AdminAuthorizationErrorCode = "unauthenticated" | "forbidden";

export class AdminAuthorizationError extends Error {
  readonly code: AdminAuthorizationErrorCode;

  constructor(code: AdminAuthorizationErrorCode, message: string) {
    super(message);
    this.name = "AdminAuthorizationError";
    this.code = code;
  }
}

export interface AdminSession {
  uid: string;
  email: string | undefined;
  token: DecodedIdToken;
}

function assertAdminClaim(token: DecodedIdToken): AdminSession {
  if (token.admin !== true) {
    throw new AdminAuthorizationError("forbidden", "This account does not have admin access.");
  }

  return { uid: token.uid, email: token.email, token };
}

export async function requireAdmin(idToken: string | null | undefined): Promise<AdminSession> {
  if (!idToken) {
    throw new AdminAuthorizationError("unauthenticated", "Admin sign-in is required.");
  }

  let token: DecodedIdToken;
  try {
    token = await getAdminAuth().verifyIdToken(idToken, true);
  } catch {
    throw new AdminAuthorizationError(
      "unauthenticated",
      "The admin session is invalid or expired.",
    );
  }

  return assertAdminClaim(token);
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!sessionCookie) {
    return null;
  }

  let token: DecodedIdToken;
  try {
    token = await getAdminAuth().verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }

  if (token.admin !== true) {
    return null;
  }

  return { uid: token.uid, email: token.email, token };
}

export async function requireAdminSession(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    throw new AdminAuthorizationError("unauthenticated", "Admin sign-in is required.");
  }

  return session;
}
