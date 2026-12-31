import "server-only";

import {
  ADMIN_SESSION_DURATION_MS,
  AdminAuthorizationError,
  requireAdmin,
  type AdminSession,
} from "@/lib/admin-auth";
import { getAdminAuth } from "@/lib/firebase-admin";

function identityToolkitUrl(): string {
  const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST?.trim();
  return emulatorHost
    ? `http://${emulatorHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`
    : "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword";
}

export type AdminSignInErrorCode = "invalid_credentials" | "forbidden" | "unavailable";

export class AdminSignInError extends Error {
  readonly code: AdminSignInErrorCode;

  constructor(code: AdminSignInErrorCode, message: string) {
    super(message);
    this.name = "AdminSignInError";
    this.code = code;
  }
}

interface SignInPayload {
  idToken?: string;
  error?: { message?: string };
}

export interface AdminSignInResult {
  session: AdminSession;
  sessionCookie: string;
}

function firebaseWebApiKey(): string | null {
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  return key ? key : null;
}

export async function signInAdminWithPassword(
  email: string,
  password: string,
): Promise<AdminSignInResult> {
  const apiKey = firebaseWebApiKey();
  if (!apiKey) {
    throw new AdminSignInError(
      "unavailable",
      "Admin sign-in is not configured: NEXT_PUBLIC_FIREBASE_API_KEY is missing.",
    );
  }

  let response: Response;
  try {
    response = await fetch(`${identityToolkitUrl()}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
      cache: "no-store",
    });
  } catch {
    throw new AdminSignInError(
      "unavailable",
      "Couldn't reach Firebase sign-in. Check the connection and try again.",
    );
  }

  let payload: SignInPayload = {};
  try {
    payload = (await response.json()) as SignInPayload;
  } catch {
    payload = {};
  }

  if (!response.ok || !payload.idToken) {
    const code = payload.error?.message ?? "";
    if (
      /EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS|USER_DISABLED|INVALID_EMAIL/.test(
        code,
      )
    ) {
      throw new AdminSignInError("invalid_credentials", "Incorrect email or password.");
    }
    if (/CONFIGURATION_NOT_FOUND|OPERATION_NOT_ALLOWED/.test(code)) {
      throw new AdminSignInError(
        "unavailable",
        "Email/password sign-in is not enabled for this Firebase project.",
      );
    }
    throw new AdminSignInError("unavailable", "Firebase sign-in failed. Try again.");
  }

  let session: AdminSession;
  try {
    session = await requireAdmin(payload.idToken);
  } catch (error) {
    if (error instanceof AdminAuthorizationError && error.code === "forbidden") {
      throw new AdminSignInError("forbidden", "This account does not have admin access.");
    }
    throw new AdminSignInError("unavailable", "Couldn't verify the admin account. Try again.");
  }

  let sessionCookie: string;
  try {
    sessionCookie = await getAdminAuth().createSessionCookie(payload.idToken, {
      expiresIn: ADMIN_SESSION_DURATION_MS,
    });
  } catch {
    throw new AdminSignInError("unavailable", "Couldn't start an admin session. Try again.");
  }

  return { session, sessionCookie };
}
