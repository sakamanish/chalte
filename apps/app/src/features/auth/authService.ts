import { isFirebaseConfigComplete, missingFirebaseConfigKeys } from "@chalte/firebase";
import type { Gender } from "@chalte/validation";
import { signInWithCustomToken, signOut, type User } from "firebase/auth";
import { deleteField, doc, getDoc, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import { httpsCallable, type FunctionsError } from "firebase/functions";

import { firebaseConfig, getFirebaseClient } from "@/lib/firebase";

export type AuthIssueCode =
  "backend_missing" | "network" | "rate_limited" | "invalid_response" | "unknown";

export interface AuthFailure {
  ok: false;
  code: AuthIssueCode;
  title: string;
  message: string;
}

export type AuthResult<T> = { ok: true; data: T } | AuthFailure;

export interface UserProfile {
  uid: string;
  phone: string;
  name: string;
  gender?: Gender;
  email?: string;
  photoURL?: string;
  role: "rider" | "driver" | "admin";
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RegistrationInput {
  name: string;
  gender?: Gender;
  email?: string;
  photoURL?: string;
}

export interface ProfileUpdateInput {
  name: string;
  gender?: Gender;
  email?: string;
  /** undefined keeps the current photo, null removes it, a string replaces it. */
  photoURL?: string | null;
}

export function isFirebaseConfigured(): boolean {
  return isFirebaseConfigComplete(firebaseConfig);
}

function missingConfigMessage(): string {
  const keys = missingFirebaseConfigKeys(firebaseConfig);
  return `Firebase client config is missing (${keys.map((key) => `EXPO_PUBLIC_FIREBASE_${key.replace(/[A-Z]/g, (char) => `_${char}`).toUpperCase()}`).join(", ")}).`;
}

export function backendMissingFailure(): AuthFailure {
  const detail = isFirebaseConfigured() ? "" : ` ${missingConfigMessage()}`;
  return {
    ok: false,
    code: "backend_missing",
    title: "OTP service not connected yet",
    message: `Phone verification needs the sendOtp and verifyOtp Cloud Functions deployed to this Firebase project with the 2Factor.in secret configured. No SMS was sent.${detail}`,
  };
}

function callableCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as FunctionsError).code);
  }
  return "";
}

function mapCallableError(error: unknown, action: "send" | "verify"): AuthFailure {
  const code = callableCode(error);
  const rawMessage = error instanceof Error ? error.message : "";
  const missing =
    code === "functions/not-found" ||
    code === "functions/unimplemented" ||
    (code !== "functions/internal" && /not found|does not exist|unimplemented/i.test(rawMessage));

  if (missing) {
    return {
      ok: false,
      code: "backend_missing",
      title: "OTP service not connected yet",
      message: `The ${action === "send" ? "sendOtp" : "verifyOtp"} Cloud Function is not deployed for this Firebase project, so phone verification is unavailable.`,
    };
  }
  const serverMessage =
    rawMessage.length > 0 && rawMessage.length <= 200 && !/^functions\//.test(rawMessage)
      ? rawMessage
      : "";

  if (code === "functions/resource-exhausted") {
    return {
      ok: false,
      code: "rate_limited",
      title: "Too many attempts",
      message: serverMessage || "Please wait a few minutes before requesting another OTP.",
    };
  }
  if (code === "functions/invalid-argument") {
    return {
      ok: false,
      code: "unknown",
      title: action === "send" ? "Check your phone number" : "Check the code",
      message: serverMessage || "The details you entered were not accepted. Please try again.",
    };
  }
  if (code === "functions/failed-precondition") {
    return {
      ok: false,
      code: "unknown",
      title: action === "send" ? "Couldn't send the OTP" : "Request a new code",
      message:
        serverMessage || "The verification service is not ready yet. Please try again shortly.",
    };
  }
  if (code === "functions/internal") {
    return {
      ok: false,
      code: "unknown",
      title: action === "send" ? "Couldn't send the OTP" : "Couldn't verify the OTP",
      message:
        serverMessage && !/^internal$/i.test(serverMessage)
          ? serverMessage
          : "The verification service hit an unexpected error. Please try again.",
    };
  }
  if (code === "functions/unavailable") {
    if (/SMS provider|2Factor/i.test(serverMessage)) {
      return {
        ok: false,
        code: "network",
        title: action === "send" ? "Couldn't send the SMS" : "Couldn't confirm the code",
        message: serverMessage,
      };
    }
    if (/network|offline|fetch|failed to get document/i.test(rawMessage)) {
      return {
        ok: false,
        code: "network",
        title: "Connection problem",
        message:
          "We couldn't reach the verification service. Check your internet connection and try again.",
      };
    }
    return {
      ok: false,
      code: "network",
      title: action === "send" ? "Couldn't send the OTP" : "Couldn't verify the OTP",
      message:
        serverMessage || "The verification service is temporarily unavailable. Please try again.",
    };
  }
  return {
    ok: false,
    code: "unknown",
    title: action === "send" ? "Couldn't send the OTP" : "Couldn't verify the OTP",
    message: serverMessage || "Something went wrong. Please try again.",
  };
}

export async function requestOtp(phoneE164: string): Promise<AuthResult<{ sent: true }>> {
  if (!isFirebaseConfigured()) {
    return backendMissingFailure();
  }

  try {
    const client = getFirebaseClient();
    const sendOtp = httpsCallable<{ phone: string }, { sent: boolean; expiresInSeconds: number }>(
      client.functions,
      "sendOtp",
    );
    await sendOtp({ phone: phoneE164 });
    return { ok: true, data: { sent: true } };
  } catch (error) {
    return mapCallableError(error, "send");
  }
}

export async function verifyOtp(phoneE164: string, code: string): Promise<AuthResult<User>> {
  if (!isFirebaseConfigured()) {
    return backendMissingFailure();
  }

  try {
    const client = getFirebaseClient();
    const verify = httpsCallable<
      { phone: string; code: string },
      { customToken?: string; isNewUser?: boolean; phone?: string }
    >(client.functions, "verifyOtp");
    const response = await verify({ phone: phoneE164, code });
    const customToken = response.data?.customToken;
    if (!customToken) {
      return {
        ok: false,
        code: "invalid_response",
        title: "Verification service misconfigured",
        message: "The verifyOtp function replied without a sign-in token. No session was created.",
      };
    }
    const credential = await signInWithCustomToken(client.auth, customToken);
    return { ok: true, data: credential.user };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error) {
      const code = callableCode(error);
      if (code.startsWith("auth/")) {
        return {
          ok: false,
          code: "unknown",
          title: "Couldn't start the session",
          message: "Phone verification succeeded, but Firebase Auth rejected the sign-in token.",
        };
      }
    }
    return mapCallableError(error, "verify");
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const client = getFirebaseClient();
  const snapshot = await getDoc(doc(client.firestore, "users", uid));
  if (!snapshot.exists()) {
    return null;
  }
  return { uid, ...(snapshot.data() as Omit<UserProfile, "uid">) };
}

export async function registerUserProfile(
  user: User,
  input: RegistrationInput,
): Promise<AuthResult<UserProfile>> {
  if (!isFirebaseConfigured()) {
    const failure = backendMissingFailure();
    return {
      ...failure,
      title: "Account service not connected yet",
      message:
        "Registration needs a verified Firebase session and Firestore. Configure Firebase and complete phone verification first. Nothing was saved.",
    };
  }

  const phone = user.phoneNumber;
  if (!phone) {
    return {
      ok: false,
      code: "backend_missing",
      title: "Verify your phone first",
      message:
        "Registration unlocks after phone verification. The OTP Cloud Functions are not connected yet, so no verified session exists. Nothing was saved.",
    };
  }

  try {
    const client = getFirebaseClient();
    const profile: Omit<UserProfile, "uid" | "createdAt" | "updatedAt"> = {
      phone,
      name: input.name.trim(),
      ...(input.gender ? { gender: input.gender } : {}),
      ...(input.email ? { email: input.email } : {}),
      ...(input.photoURL ? { photoURL: input.photoURL } : {}),
      role: "rider",
      isActive: true,
    };
    await setDoc(doc(client.firestore, "users", user.uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true, data: { uid: user.uid, ...profile } };
  } catch (error) {
    return {
      ok: false,
      code: "unknown",
      title: "Couldn't save your profile",
      message:
        error instanceof Error && error.message
          ? error.message
          : "Firestore rejected the profile write. Please try again.",
    };
  }
}

export async function updateUserProfile(
  uid: string,
  input: ProfileUpdateInput,
): Promise<AuthResult<UserProfile>> {
  const client = getFirebaseClient();
  const name = input.name.trim();
  const existing = await fetchUserProfile(uid);
  if (!existing) {
    return {
      ok: false,
      code: "unknown",
      title: "Profile not found",
      message: "Your Chalte profile could not be found. Sign out and sign in again.",
    };
  }
  try {
    const payload: Record<string, unknown> = {
      name,
      updatedAt: serverTimestamp(),
      ...(input.email ? { email: input.email } : { email: deleteField() }),
      ...(input.gender ? { gender: input.gender } : { gender: deleteField() }),
    };
    if (input.photoURL === null) {
      payload.photoURL = deleteField();
    } else if (typeof input.photoURL === "string") {
      payload.photoURL = input.photoURL;
    }
    await setDoc(doc(client.firestore, "users", uid), payload, { merge: true });
    const next: UserProfile = {
      ...existing,
      name,
      email: input.email,
      gender: input.gender,
      photoURL: input.photoURL === null ? undefined : (input.photoURL ?? existing.photoURL),
    };
    return { ok: true, data: next };
  } catch (error) {
    return {
      ok: false,
      code: "unknown",
      title: "Couldn't update your profile",
      message:
        error instanceof Error && error.message
          ? error.message
          : "Firestore rejected the profile update. Please try again.",
    };
  }
}

export async function signOutUser(): Promise<AuthResult<{ signedOut: true }>> {
  if (!isFirebaseConfigured()) {
    return { ok: true, data: { signedOut: true } };
  }
  try {
    await signOut(getFirebaseClient().auth);
    return { ok: true, data: { signedOut: true } };
  } catch (error) {
    return {
      ok: false,
      code: "unknown",
      title: "Couldn't sign out",
      message: error instanceof Error ? error.message : "Please try again.",
    };
  }
}
