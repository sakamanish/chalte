import { createHash } from "node:crypto";

export const OTP_CODE_PATTERN = /^\d{6}$/;
export const OTP_TTL_MS = 5 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 30 * 1000;
export const SEND_WINDOW_MS = 60 * 60 * 1000;
export const MAX_SENDS_PER_WINDOW = 5;
export const MAX_VERIFY_ATTEMPTS = 5;
export const CALLER_WINDOW_MS = 15 * 60 * 1000;
export const MAX_SENDS_PER_CALLER = 20;

const INDIAN_MOBILE_E164 = /^\+91[6-9]\d{9}$/;

export function isValidIndianMobileE164(phone: unknown): phone is string {
  return typeof phone === "string" && INDIAN_MOBILE_E164.test(phone);
}

export function isValidOtpCode(value: unknown): value is string {
  return typeof value === "string" && OTP_CODE_PATTERN.test(value);
}

export function phoneToKey(phone: string): string {
  return createHash("sha256").update(phone).digest("hex");
}

export function phoneDigits(phone: string): string {
  return phone.replace(/^\+/, "");
}

export interface SendLimitState {
  lastSentAtMs?: number;
  windowStartedAtMs?: number;
  sendCount?: number;
}

export type SendLimitDecision =
  | { allowed: true; windowStartedAtMs: number; sendCount: number }
  | { allowed: false; reason: "cooldown"; retryAfterSeconds: number }
  | { allowed: false; reason: "limit"; retryAfterSeconds: number };

export function evaluateSendLimit(state: SendLimitState, nowMs: number): SendLimitDecision {
  if (state.lastSentAtMs !== undefined) {
    const elapsed = nowMs - state.lastSentAtMs;
    if (elapsed < RESEND_COOLDOWN_MS) {
      return {
        allowed: false,
        reason: "cooldown",
        retryAfterSeconds: Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000),
      };
    }
  }

  const windowStart = state.windowStartedAtMs;
  const windowActive = windowStart !== undefined && nowMs - windowStart < SEND_WINDOW_MS;
  const windowStartedAtMs = windowActive ? windowStart : nowMs;
  const sendCount = windowActive ? (state.sendCount ?? 0) : 0;

  if (sendCount >= MAX_SENDS_PER_WINDOW) {
    return {
      allowed: false,
      reason: "limit",
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((windowStartedAtMs + SEND_WINDOW_MS - nowMs) / 1000),
      ),
    };
  }

  return { allowed: true, windowStartedAtMs, sendCount: sendCount + 1 };
}

export interface CallerLimitState {
  windowStartedAtMs?: number;
  sendCount?: number;
}

export type CallerLimitDecision =
  | { allowed: true; windowStartedAtMs: number; sendCount: number }
  | { allowed: false; retryAfterSeconds: number };

export function evaluateCallerLimit(
  state: CallerLimitState | undefined,
  nowMs: number,
): CallerLimitDecision {
  const windowStart = state?.windowStartedAtMs;
  const windowActive = windowStart !== undefined && nowMs - windowStart < CALLER_WINDOW_MS;
  const windowStartedAtMs = windowActive ? windowStart : nowMs;
  const sendCount = windowActive ? (state?.sendCount ?? 0) : 0;

  if (sendCount >= MAX_SENDS_PER_CALLER) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((windowStartedAtMs + CALLER_WINDOW_MS - nowMs) / 1000),
      ),
    };
  }

  return { allowed: true, windowStartedAtMs, sendCount: sendCount + 1 };
}

export function callerKeyFromHeaders(
  headers: Record<string, string | string[] | undefined> | undefined,
): string {
  const forwarded = headers?.["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const ip = raw?.split(",")[0]?.trim();
  return ip && ip.length > 0 ? ip : "unknown";
}

export type OtpSessionStatus = "pending" | "verified" | "locked";

export interface OtpSessionState {
  status?: OtpSessionStatus;
  expiresAtMs?: number;
  attempts?: number;
  maxAttempts?: number;
}

export type VerifyGateDecision =
  | { result: "missing" }
  | { result: "used" }
  | { result: "locked" }
  | { result: "expired" }
  | { result: "check"; attempts: number; maxAttempts: number };

export function evaluateVerifyGate(
  state: OtpSessionState | undefined,
  nowMs: number,
): VerifyGateDecision {
  if (!state || state.status === undefined) {
    return { result: "missing" };
  }
  if (state.status === "verified") {
    return { result: "used" };
  }
  if (state.status === "locked") {
    return { result: "locked" };
  }
  if (state.expiresAtMs === undefined || state.expiresAtMs <= nowMs) {
    return { result: "expired" };
  }

  const maxAttempts = state.maxAttempts ?? MAX_VERIFY_ATTEMPTS;
  const attempts = state.attempts ?? 0;
  if (attempts >= maxAttempts) {
    return { result: "locked" };
  }

  return { result: "check", attempts, maxAttempts };
}

export type FailedAttemptDecision =
  | { result: "missing" }
  | { result: "used" }
  | { result: "locked" }
  | { result: "expired" }
  | { result: "counted"; attempts: number; attemptsRemaining: number; locked: boolean };

export function recordFailedAttempt(
  state: OtpSessionState | undefined,
  nowMs: number,
): FailedAttemptDecision {
  const gate = evaluateVerifyGate(state, nowMs);
  if (gate.result !== "check") {
    return gate;
  }

  const attempts = gate.attempts + 1;
  return {
    result: "counted",
    attempts,
    attemptsRemaining: Math.max(0, gate.maxAttempts - attempts),
    locked: attempts >= gate.maxAttempts,
  };
}
