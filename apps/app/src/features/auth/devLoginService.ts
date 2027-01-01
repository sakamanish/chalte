import { signInWithEmailAndPassword } from "firebase/auth";

import { getFirebaseClient } from "@/lib/firebase";
import { isDevLoginEnabled } from "@/lib/devLogin";

export interface DevLoginResult {
  ok: true;
}

export interface DevLoginFailure {
  ok: false;
  message: string;
}

const FRIENDLY_ERRORS: Record<string, string> = {
  "auth/invalid-credential": "Incorrect email or password for this test account.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/user-not-found": "No test account with this email. Run the seed script first.",
  "auth/wrong-password": "Incorrect email or password for this test account.",
  "auth/user-disabled": "This test account is disabled.",
  "auth/too-many-requests": "Too many attempts. Wait a moment and try again.",
  "auth/network-request-failed": "Couldn't reach the Firebase Auth emulator. Is it running?",
};

export async function devLoginWithEmail(
  email: string,
  password: string,
): Promise<DevLoginResult | DevLoginFailure> {
  if (!isDevLoginEnabled()) {
    return { ok: false, message: "Developer login is disabled in this build." };
  }
  try {
    const { auth } = getFirebaseClient();
    await signInWithEmailAndPassword(auth, email.trim(), password);
    return { ok: true };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    return {
      ok: false,
      message: FRIENDLY_ERRORS[code] ?? "Couldn't sign in to the test account.",
    };
  }
}
