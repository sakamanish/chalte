import { phoneDigits } from "./otpCore.js";

export const TWOFACTOR_BASE_URL = "https://2factor.in";
export const TWOFACTOR_TIMEOUT_MS = 10_000;

export type TwoFactorFailureCode = "provider_rejected" | "unreachable" | "bad_response";

export class TwoFactorError extends Error {
  readonly code: TwoFactorFailureCode;

  constructor(code: TwoFactorFailureCode, message: string) {
    super(message);
    this.name = "TwoFactorError";
    this.code = code;
  }
}

export interface SendOtpInput {
  apiKey: string;
  phone: string;
  templateName?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface VerifyOtpInput {
  apiKey: string;
  sessionId: string;
  code: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

interface TwoFactorResponse {
  Status?: unknown;
  Details?: unknown;
}

const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

export function isSafeSessionId(value: unknown): value is string {
  return typeof value === "string" && SESSION_ID_PATTERN.test(value);
}

export function twoFactorBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.TWOFACTOR_BASE_URL?.trim();
  return configured && configured.length > 0 ? configured.replace(/\/+$/, "") : TWOFACTOR_BASE_URL;
}

const OTP_TEMPLATE_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

// Name of an approved SMS OTP template from the 2Factor control panel
// (OTP Services > Manage > Manage OTP Templates). When set, sendOtp asks 2Factor to
// deliver through that SMS template; when unset, plain AUTOGEN uses the account default.
export function twoFactorOtpTemplate(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const configured = env.TWOFACTOR_OTP_TEMPLATE?.trim();
  return configured && configured.length > 0 ? configured : undefined;
}

function responseDetail(payload: TwoFactorResponse): string {
  if (typeof payload.Details !== "string") {
    return "";
  }
  return payload.Details.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
}

function rejectionDetail(payload: TwoFactorResponse): string {
  const detail = responseDetail(payload);
  return detail.length > 0 && detail.length <= 120 ? detail : "request rejected";
}

async function requestTwoFactor(
  url: string,
  method: "GET" | "POST",
  fetchImpl: typeof fetch,
): Promise<TwoFactorResponse> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method,
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TWOFACTOR_TIMEOUT_MS),
    });
  } catch {
    throw new TwoFactorError("unreachable", "Could not reach the SMS provider.");
  }

  if (!response.ok) {
    throw new TwoFactorError(
      "bad_response",
      `SMS provider responded with status ${response.status}.`,
    );
  }

  try {
    return (await response.json()) as TwoFactorResponse;
  } catch {
    throw new TwoFactorError("bad_response", "SMS provider returned an unexpected response.");
  }
}

// Sends 2Factor's auto-generated SMS OTP and returns the session id that the backend
// must store and later present to the VERIFY endpoint. It always calls the /SMS/ route
// (never /VOICE/), and the API key and session id never appear in errors or logs.
export async function sendOtpViaTwoFactor(input: SendOtpInput): Promise<string> {
  const { apiKey, phone, templateName } = input;
  if (!apiKey) {
    throw new TwoFactorError("provider_rejected", "2Factor API key is not configured.");
  }
  if (templateName !== undefined && !OTP_TEMPLATE_PATTERN.test(templateName)) {
    throw new TwoFactorError("provider_rejected", "2Factor OTP template name is invalid.");
  }
  const baseUrl = (input.baseUrl ?? twoFactorBaseUrl()).replace(/\/+$/, "");
  const templateSuffix = templateName ? `/${encodeURIComponent(templateName)}` : "";
  const url = `${baseUrl}/API/V1/${encodeURIComponent(apiKey)}/SMS/${encodeURIComponent(phoneDigits(phone))}/AUTOGEN${templateSuffix}`;

  const payload = await requestTwoFactor(url, "POST", input.fetchImpl ?? fetch);
  const status = typeof payload.Status === "string" ? payload.Status.trim() : "";
  if (status !== "Success") {
    throw new TwoFactorError(
      "provider_rejected",
      `SMS provider rejected the request: ${rejectionDetail(payload)}`,
    );
  }

  const sessionId = responseDetail(payload);
  if (!isSafeSessionId(sessionId)) {
    throw new TwoFactorError("bad_response", "SMS provider returned an unexpected session value.");
  }
  return sessionId;
}

export type TwoFactorVerifyResult =
  | { status: "matched" }
  | { status: "mismatch" }
  | { status: "expired" };

// Asks 2Factor to check the code against the stored session. Only an explicit
// Status "Success" with Details "OTP Matched" counts as verified; every other reply
// is a mismatch, an expiry, or an error, never a success.
export async function verifyOtpViaTwoFactor(input: VerifyOtpInput): Promise<TwoFactorVerifyResult> {
  const { apiKey, sessionId, code } = input;
  if (!apiKey) {
    throw new TwoFactorError("provider_rejected", "2Factor API key is not configured.");
  }
  if (!isSafeSessionId(sessionId) || !/^\d{4,8}$/.test(code)) {
    throw new TwoFactorError("provider_rejected", "Stored OTP session is invalid.");
  }

  const baseUrl = (input.baseUrl ?? twoFactorBaseUrl()).replace(/\/+$/, "");
  const url = `${baseUrl}/API/V1/${encodeURIComponent(apiKey)}/SMS/VERIFY/${encodeURIComponent(sessionId)}/${encodeURIComponent(code)}`;

  const payload = await requestTwoFactor(url, "GET", input.fetchImpl ?? fetch);
  const status = typeof payload.Status === "string" ? payload.Status.trim() : "";
  const detail = responseDetail(payload);

  if (status === "Success" && detail.toLowerCase() === "otp matched") {
    return { status: "matched" };
  }
  if (/expired/i.test(detail)) {
    return { status: "expired" };
  }
  if (/mismatch|incorrect|invalid otp/i.test(detail)) {
    return { status: "mismatch" };
  }
  if (status === "Error") {
    throw new TwoFactorError(
      "provider_rejected",
      `SMS provider rejected the request: ${rejectionDetail(payload)}`,
    );
  }
  throw new TwoFactorError("bad_response", "SMS provider returned an unexpected response.");
}
