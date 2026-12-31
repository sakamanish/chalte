import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";

import { getAdminAuth } from "@/lib/firebase-admin";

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

  if (token.admin !== true) {
    throw new AdminAuthorizationError("forbidden", "This account does not have admin access.");
  }

  return { uid: token.uid, email: token.email, token };
}
