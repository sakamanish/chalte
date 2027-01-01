import { randomUUID } from "node:crypto";

import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";

import {
  callerKeyFromHeaders,
  CALLER_WINDOW_MS,
  evaluateCallerLimit,
  evaluateSendLimit,
  evaluateVerifyGate,
  isValidIndianMobileE164,
  isValidOtpCode,
  MAX_VERIFY_ATTEMPTS,
  OTP_TTL_MS,
  phoneToKey,
  recordFailedAttempt,
  type CallerLimitDecision,
  type CallerLimitState,
  type OtpSessionState,
} from "./otpCore.js";
import {
  isSafeSessionId,
  sendOtpViaTwoFactor,
  TwoFactorError,
  verifyOtpViaTwoFactor,
  type TwoFactorVerifyResult,
} from "./twofactor.js";

const REGION = process.env.FUNCTIONS_REGION ?? "asia-south1";
const twoFactorApiKey = defineSecret("TWOFACTOR_API_KEY");

const OTP_SESSIONS = "otpSessions";
const PHONE_INDEX = "phoneIndex";
const USERS = "users";

// Per-instance ceiling on OTP sends from one caller (client IP). The effective limit across
// the deployment is MAX_SENDS_PER_CALLER per warm instance; this stops one caller rotating
// through phone numbers on a single instance.
const callerSendState = new Map<string, CallerLimitState>();
const CALLER_STATE_MAX_ENTRIES = 10000;

function takeCallerSendSlot(caller: string, nowMs: number): CallerLimitDecision {
  if (callerSendState.size >= CALLER_STATE_MAX_ENTRIES) {
    for (const [key, state] of callerSendState) {
      if (nowMs - (state.windowStartedAtMs ?? 0) >= CALLER_WINDOW_MS) {
        callerSendState.delete(key);
      }
    }
    if (callerSendState.size >= CALLER_STATE_MAX_ENTRIES) {
      callerSendState.clear();
    }
  }
  const decision = evaluateCallerLimit(callerSendState.get(caller), nowMs);
  if (decision.allowed) {
    callerSendState.set(caller, {
      windowStartedAtMs: decision.windowStartedAtMs,
      sendCount: decision.sendCount,
    });
  }
  return decision;
}

function toMillis(value: unknown): number | undefined {
  return value instanceof Timestamp ? value.toMillis() : undefined;
}

function sessionToState(data: Record<string, unknown> | undefined): OtpSessionState | undefined {
  if (!data) {
    return undefined;
  }
  return {
    status: data.status as OtpSessionState["status"],
    expiresAtMs: toMillis(data.expiresAt),
    attempts: typeof data.attempts === "number" ? data.attempts : undefined,
    maxAttempts: typeof data.maxAttempts === "number" ? data.maxAttempts : undefined,
  };
}

function gateFailure(gate: {
  result: "missing" | "used" | "locked" | "expired";
}): HttpsError {
  switch (gate.result) {
    case "missing":
      return new HttpsError("failed-precondition", "Request a new verification code first.");
    case "used":
      return new HttpsError("failed-precondition", "This code was already used. Request a new one.");
    case "expired":
      return new HttpsError("failed-precondition", "This code has expired. Request a new one.");
    case "locked":
      return new HttpsError(
        "resource-exhausted",
        "Too many incorrect attempts. Request a new code.",
      );
  }
}

export const sendOtp = onCall(
  { region: REGION, secrets: [twoFactorApiKey], timeoutSeconds: 20, maxInstances: 10 },
  async (request) => {
    const phone = (request.data as { phone?: unknown } | null)?.phone;
    if (!isValidIndianMobileE164(phone)) {
      throw new HttpsError("invalid-argument", "Enter a valid 10-digit Indian mobile number.");
    }

    const nowMs = Date.now();
    const caller = callerKeyFromHeaders(request.rawRequest?.headers);
    const callerLimit = takeCallerSendSlot(caller, nowMs);
    if (!callerLimit.allowed) {
      throw new HttpsError(
        "resource-exhausted",
        `Too many verification requests from this device. Try again in about ${Math.ceil(callerLimit.retryAfterSeconds / 60)} minute(s).`,
      );
    }

    const apiKey = twoFactorApiKey.value();
    if (!apiKey) {
      throw new HttpsError(
        "failed-precondition",
        "The OTP service is not configured yet. Add the TWOFACTOR_API_KEY secret and redeploy.",
      );
    }

    const db = getFirestore();
    const sessionRef = db.collection(OTP_SESSIONS).doc(phoneToKey(phone));

    const limit = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(sessionRef);
      const data = snapshot.data();
      const decision = evaluateSendLimit(
        {
          lastSentAtMs: toMillis(data?.lastSentAt),
          windowStartedAtMs: toMillis(data?.windowStartedAt),
          sendCount: typeof data?.sendCount === "number" ? data.sendCount : undefined,
        },
        nowMs,
      );
      if (!decision.allowed) {
        return decision;
      }
      transaction.set(
        sessionRef,
        {
          phone,
          lastSentAt: Timestamp.fromMillis(nowMs),
          windowStartedAt: Timestamp.fromMillis(decision.windowStartedAtMs),
          sendCount: decision.sendCount,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return decision;
    });

    if (!limit.allowed) {
      if (limit.reason === "cooldown") {
        throw new HttpsError(
          "resource-exhausted",
          `Please wait ${limit.retryAfterSeconds} seconds before requesting another code.`,
        );
      }
      const minutes = Math.ceil(limit.retryAfterSeconds / 60);
      throw new HttpsError(
        "resource-exhausted",
        `This number requested too many codes. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      );
    }

    let providerSessionId: string;
    try {
      providerSessionId = await sendOtpViaTwoFactor({ apiKey, phone });
    } catch (error) {
      if (error instanceof TwoFactorError) {
        console.error("2Factor send failed", { code: error.code });
        if (error.code === "provider_rejected") {
          throw new HttpsError(
            "failed-precondition",
            "The SMS provider rejected the OTP request. Check the 2Factor account and try again.",
          );
        }
        throw new HttpsError(
          "unavailable",
          "Couldn't reach the SMS provider. Please try again in a moment.",
        );
      }
      console.error("2Factor send failed unexpectedly");
      throw new HttpsError("unavailable", "Couldn't send the code. Please try again in a moment.");
    }

    // The 2Factor session id stays in the server-only session document; the client never receives it.
    await sessionRef.set(
      {
        phone,
        providerSessionId,
        status: "pending",
        attempts: 0,
        maxAttempts: MAX_VERIFY_ATTEMPTS,
        expiresAt: Timestamp.fromMillis(nowMs + OTP_TTL_MS),
        issuedAt: Timestamp.fromMillis(nowMs),
        verifiedAt: FieldValue.delete(),
        salt: FieldValue.delete(),
        codeHash: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return { sent: true as const, expiresInSeconds: Math.floor(OTP_TTL_MS / 1000) };
  },
);

export const verifyOtp = onCall(
  { region: REGION, secrets: [twoFactorApiKey], timeoutSeconds: 20, maxInstances: 10 },
  async (request) => {
    // Only the phone number and the code are read from the client; any other fields,
    // such as a client-supplied session id or success flag, are ignored.
    const data = request.data as { phone?: unknown; code?: unknown } | null;
    const phone = data?.phone;
    const code = typeof data?.code === "string" ? data.code.trim() : "";

    if (!isValidIndianMobileE164(phone)) {
      throw new HttpsError("invalid-argument", "Enter a valid 10-digit Indian mobile number.");
    }
    if (!isValidOtpCode(code)) {
      throw new HttpsError("invalid-argument", "Enter the 6-digit code sent by SMS.");
    }

    const apiKey = twoFactorApiKey.value();
    if (!apiKey) {
      throw new HttpsError(
        "failed-precondition",
        "The OTP service is not configured yet. Add the TWOFACTOR_API_KEY secret and redeploy.",
      );
    }

    const db = getFirestore();
    const key = phoneToKey(phone);
    const sessionRef = db.collection(OTP_SESSIONS).doc(key);
    const phoneIndexRef = db.collection(PHONE_INDEX).doc(key);
    const nowMs = Date.now();

    // The session id is read only from the server-side session document for this phone.
    const preSnap = await sessionRef.get();
    const preData = preSnap.data();
    const preGate = evaluateVerifyGate(sessionToState(preData), nowMs);
    if (preGate.result !== "check") {
      throw gateFailure(preGate);
    }
    const providerSessionId = preData?.providerSessionId;
    if (!isSafeSessionId(providerSessionId)) {
      throw new HttpsError("failed-precondition", "Request a new verification code first.");
    }

    let providerResult: TwoFactorVerifyResult;
    try {
      providerResult = await verifyOtpViaTwoFactor({
        apiKey,
        sessionId: providerSessionId,
        code,
      });
    } catch (error) {
      if (error instanceof TwoFactorError) {
        console.error("2Factor verify failed", { code: error.code });
        if (error.code === "provider_rejected") {
          throw new HttpsError(
            "failed-precondition",
            "The SMS provider could not confirm this code. Request a new code and try again.",
          );
        }
        throw new HttpsError(
          "unavailable",
          "Couldn't reach the SMS provider to confirm the code. Please try again in a moment.",
        );
      }
      console.error("2Factor verify failed unexpectedly");
      throw new HttpsError(
        "unavailable",
        "Couldn't confirm the code. Please try again in a moment.",
      );
    }

    if (providerResult.status === "expired") {
      throw new HttpsError("failed-precondition", "This code has expired. Request a new one.");
    }

    const verifiedProviderSessionId = providerSessionId;

    const outcome = await db.runTransaction(async (transaction) => {
      const sessionSnap = await transaction.get(sessionRef);
      const sessionData = sessionSnap.data();
      const checkNowMs = Date.now();
      const gate = evaluateVerifyGate(sessionToState(sessionData), checkNowMs);
      if (gate.result !== "check") {
        return { kind: gate.result } as const;
      }
      // A resend replaces the stored session id; a code checked against the old one is no longer valid.
      if (sessionData?.providerSessionId !== verifiedProviderSessionId) {
        return { kind: "stale" as const };
      }

      if (providerResult.status !== "matched") {
        const failed = recordFailedAttempt(sessionToState(sessionData), checkNowMs);
        if (failed.result !== "counted") {
          return { kind: failed.result } as const;
        }
        transaction.update(sessionRef, {
          attempts: failed.attempts,
          ...(failed.locked ? { status: "locked" } : {}),
          updatedAt: FieldValue.serverTimestamp(),
        });
        return {
          kind: "mismatch" as const,
          attemptsRemaining: failed.attemptsRemaining,
          locked: failed.locked,
        };
      }

      const indexSnap = await transaction.get(phoneIndexRef);
      const existingUid = indexSnap.data()?.uid;
      let uid: string;
      let isNewUser = false;

      if (typeof existingUid === "string" && existingUid.length > 0) {
        uid = existingUid;
        const userSnap = await transaction.get(db.collection(USERS).doc(uid));
        isNewUser = !userSnap.exists;
      } else {
        uid = `u_${randomUUID()}`;
        isNewUser = true;
        transaction.set(phoneIndexRef, {
          uid,
          phone,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      // Mark the session used in the same transaction so the code can never be replayed.
      transaction.update(sessionRef, {
        status: "verified",
        verifiedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { kind: "verified" as const, uid, isNewUser };
    });

    switch (outcome.kind) {
      case "missing":
        throw new HttpsError("failed-precondition", "Request a new verification code first.");
      case "used":
        throw new HttpsError(
          "failed-precondition",
          "This code was already used. Request a new one.",
        );
      case "expired":
        throw new HttpsError("failed-precondition", "This code has expired. Request a new one.");
      case "locked":
        throw new HttpsError(
          "resource-exhausted",
          "Too many incorrect attempts. Request a new code.",
        );
      case "stale":
        throw new HttpsError(
          "failed-precondition",
          "A newer code was sent. Enter the latest code.",
        );
      case "mismatch": {
        if (outcome.locked) {
          throw new HttpsError(
            "resource-exhausted",
            "Too many incorrect attempts. Request a new code.",
          );
        }
        const attemptsRemaining = outcome.attemptsRemaining;
        throw new HttpsError(
          "invalid-argument",
          `Incorrect code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? "" : "s"} left.`,
        );
      }
      case "verified":
        break;
    }

    // Attach the verified phone number to the Firebase Auth user so the client
    // profile write uses the server-verified number, never a client-supplied UID.
    const auth = getAuth();
    try {
      await auth.getUser(outcome.uid);
    } catch (error) {
      if ((error as { code?: string }).code === "auth/user-not-found") {
        try {
          await auth.createUser({ uid: outcome.uid, phoneNumber: phone });
        } catch (createError) {
          if ((createError as { code?: string }).code !== "auth/phone-number-already-exists") {
            throw new HttpsError("internal", "Couldn't prepare the account after verification.");
          }
        }
      } else {
        throw new HttpsError("internal", "Couldn't prepare the account after verification.");
      }
    }

    let customToken: string;
    try {
      customToken = await auth.createCustomToken(outcome.uid);
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      console.error("Failed to create custom token", { code });
      if (code === "auth/insufficient-permission") {
        throw new HttpsError(
          "failed-precondition",
          "Sign-in is not configured for this Firebase project yet. Grant the Service Account Token Creator role to the functions service account and try again.",
        );
      }
      throw new HttpsError("internal", "Couldn't finish signing you in. Please try again.");
    }
    return { customToken, isNewUser: outcome.isNewUser, phone };
  },
);
