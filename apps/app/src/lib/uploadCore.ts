export interface UploadProgress {
  bytesTransferred: number;
  totalBytes: number;
  percent: number;
}

export type UploadFailureCode =
  | "network"
  | "unauthenticated"
  | "unauthorized"
  | "unsupported_type"
  | "empty_file"
  | "too_large"
  | "missing_file"
  | "invalid_response"
  | "unknown";

export interface UploadFailure {
  ok: false;
  code: UploadFailureCode;
  message: string;
  retryable: boolean;
}

export type UploadAttemptResult = { ok: true; storagePath: string } | UploadFailure;

export const LICENCE_MAX_BYTES = 10 * 1024 * 1024;
export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export const SUPPORTED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

export const LICENCE_MIME_TYPES = [...SUPPORTED_IMAGE_MIME_TYPES, "application/pdf"] as const;

export const LICENCE_FORMAT_MESSAGE =
  "Choose a JPG, PNG, WebP or HEIC image or a PDF of your licence.";
export const PHOTO_FORMAT_MESSAGE = "Choose a JPG, PNG, WebP or HEIC image.";

const MIME_BY_EXTENSION: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".pdf": "application/pdf",
};

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
};

const MIME_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
};

const UID_PATTERN = /^[A-Za-z0-9_-]+$/;
const STORAGE_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export function mimeTypeFromFileName(fileName: string): string | null {
  const match = /(\.[A-Za-z0-9]+)$/.exec(fileName.trim());
  if (!match) {
    return null;
  }
  return MIME_BY_EXTENSION[match[1].toLowerCase()] ?? null;
}

export function normalizeMimeType(
  mimeType: string | null | undefined,
  fileName: string,
): string | null {
  const cleaned = (mimeType ?? "").split(";")[0].trim().toLowerCase();
  if (cleaned && cleaned !== "application/octet-stream") {
    return MIME_ALIASES[cleaned] ?? cleaned;
  }
  return mimeTypeFromFileName(fileName);
}

export function extensionForMime(mimeType: string): string {
  return EXTENSION_BY_MIME[mimeType.toLowerCase()] ?? "bin";
}

export function isLicenceMimeType(mimeType: string): boolean {
  return (LICENCE_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function isSupportedImageMimeType(mimeType: string): boolean {
  return (SUPPORTED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function validateLicenceFile(input: {
  mimeType: string | null | undefined;
  fileName: string;
  size: number | null;
}): { ok: true; mimeType: string } | { ok: false; failure: UploadFailure } {
  const mimeType = normalizeMimeType(input.mimeType, input.fileName);
  if (!mimeType || !isLicenceMimeType(mimeType)) {
    return {
      ok: false,
      failure: {
        ok: false,
        code: "unsupported_type",
        message: `${LICENCE_FORMAT_MESSAGE} Nothing was uploaded.`,
        retryable: false,
      },
    };
  }
  if (input.size !== null && input.size <= 0) {
    return {
      ok: false,
      failure: {
        ok: false,
        code: "empty_file",
        message: "That file is empty. Choose another file. Nothing was uploaded.",
        retryable: false,
      },
    };
  }
  if (input.size !== null && input.size > LICENCE_MAX_BYTES) {
    return {
      ok: false,
      failure: {
        ok: false,
        code: "too_large",
        message: "Choose a file under 10 MB. Nothing was uploaded.",
        retryable: false,
      },
    };
  }
  return { ok: true, mimeType };
}

export function validateProfilePhoto(input: {
  mimeType: string | null | undefined;
  fileName: string;
  size: number | null;
}): { ok: true; mimeType: string } | { ok: false; failure: UploadFailure } {
  const mimeType = normalizeMimeType(input.mimeType, input.fileName);
  if (!mimeType || !isSupportedImageMimeType(mimeType)) {
    return {
      ok: false,
      failure: {
        ok: false,
        code: "unsupported_type",
        message: `${PHOTO_FORMAT_MESSAGE} Nothing was uploaded.`,
        retryable: false,
      },
    };
  }
  if (input.size !== null && input.size <= 0) {
    return {
      ok: false,
      failure: {
        ok: false,
        code: "empty_file",
        message: "That photo is empty. Choose another image. Nothing was uploaded.",
        retryable: false,
      },
    };
  }
  if (input.size !== null && input.size > PROFILE_PHOTO_MAX_BYTES) {
    return {
      ok: false,
      failure: {
        ok: false,
        code: "too_large",
        message: "Choose a photo under 5 MB. Nothing was uploaded.",
        retryable: false,
      },
    };
  }
  return { ok: true, mimeType };
}

function sanitizeUid(uid: string): string {
  if (!UID_PATTERN.test(uid)) {
    throw new Error("Invalid member id for upload.");
  }
  return uid;
}

// Deterministic name: a resubmission replaces the member's only licence file
// instead of leaving orphaned uploads behind.
export function verificationStoragePath(uid: string, mimeType: string): string {
  return `verificationDocuments/${sanitizeUid(uid)}/licence.${extensionForMime(mimeType)}`;
}

export function profilePhotoStoragePath(uid: string, mimeType: string): string {
  return `profilePhotos/${sanitizeUid(uid)}/avatar.${extensionForMime(mimeType)}`;
}

export function buildStorageUploadUrl(bucket: string, storagePath: string): string {
  if (!bucket.trim()) {
    throw new Error("Storage bucket is not configured.");
  }
  const segments = storagePath.split("/");
  if (
    storagePath.length === 0 ||
    storagePath.startsWith("/") ||
    segments.some(
      (segment) =>
        segment === "" || segment === "." || segment === ".." || !STORAGE_NAME_PATTERN.test(segment),
    )
  ) {
    throw new Error("Invalid storage path.");
  }
  return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(storagePath)}`;
}

export function parseStorageUploadResponse(
  body: string,
  expectedPath: string,
): { ok: true; contentType: string | null; size: number | null } | UploadFailure {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    payload = null;
  }
  if (typeof payload !== "object" || payload === null) {
    return {
      ok: false,
      code: "invalid_response",
      message: "The upload finished but the storage response was invalid. Try again.",
      retryable: true,
    };
  }
  const record = payload as Record<string, unknown>;
  if (record.name !== expectedPath) {
    return {
      ok: false,
      code: "invalid_response",
      message: "The upload was saved in an unexpected place. Try again.",
      retryable: false,
    };
  }
  const contentType = typeof record.contentType === "string" ? record.contentType : null;
  const parsedSize = typeof record.size === "string" ? Number(record.size) : null;
  return {
    ok: true,
    contentType,
    size: typeof parsedSize === "number" && Number.isFinite(parsedSize) ? parsedSize : null,
  };
}

// HTTP status semantics used by Firebase Storage's JSON API:
// unauthenticated = credentials missing or expired; unauthorized = signed in
// but the storage rules deny this write.
const CLIENT_STATUS_FAILURES: Record<number, Omit<UploadFailure, "ok">> = {
  401: {
    code: "unauthenticated",
    message: "Your session has expired. Sign in again, then retry the upload.",
    retryable: false,
  },
  403: {
    code: "unauthorized",
    message:
      "Firebase Storage rejected the upload (sign in again, or check the file type and size). Nothing was saved.",
    retryable: false,
  },
};

// Retryable statuses inside the 4xx range (request timeout, rate limited).
const RETRYABLE_STATUS_CODES = new Set([408, 429]);

// Maps any HTTP response status to a user-facing failure, by status class:
// 5xx, 408 and 429 are temporary (safe to retry); other 4xx are final client
// outcomes, split by meaning (authentication, permission, bad payload).
export function classifyHttpUploadFailure(status: number, _body?: string): UploadFailure {
  if (!Number.isFinite(status) || status <= 0) {
    return {
      ok: false,
      code: "network",
      message: "Couldn't reach Firebase Storage. Check your internet connection and try again.",
      retryable: true,
    };
  }
  if (status >= 500 || RETRYABLE_STATUS_CODES.has(status)) {
    return {
      ok: false,
      code: "network",
      message: "The upload server is busy or unreachable. Check your connection and try again.",
      retryable: true,
    };
  }
  if (status >= 400) {
    const known = CLIENT_STATUS_FAILURES[status];
    if (known) {
      return { ok: false, ...known };
    }
    return {
      ok: false,
      code: "unsupported_type",
      message:
        "Firebase Storage rejected the file. Check it is a supported image or PDF under 10 MB.",
      retryable: false,
    };
  }
  return {
    ok: false,
    code: "unknown",
    message: "The upload failed. Try again.",
    retryable: false,
  };
}

export function progressPercent(bytesTransferred: number, totalBytes: number): number {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, bytesTransferred / totalBytes));
}

export interface UploadRetryOptions {
  attempts?: number;
  delaysMs?: number[];
  wait?: (ms: number) => Promise<void>;
  onRetry?: (retryNumber: number, attemptsLeft: number) => void;
  onProgress?: (progress: UploadProgress) => void;
}

export async function uploadWithRetry(
  attempt: (onProgress: (progress: UploadProgress) => void) => Promise<UploadAttemptResult>,
  options: UploadRetryOptions = {},
): Promise<UploadAttemptResult> {
  const attempts = Math.max(1, options.attempts ?? 3);
  const delays = options.delaysMs ?? [1000, 2500];
  const wait =
    options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let last: UploadFailure = {
    ok: false,
    code: "unknown",
    message: "The upload failed. Try again.",
    retryable: false,
  };

  for (let index = 0; index < attempts; index += 1) {
    const result = await attempt((progress) => {
      options.onProgress?.(progress);
    });
    if (result.ok) {
      return result;
    }
    last = result;
    if (!result.retryable || index === attempts - 1) {
      return result;
    }
    options.onRetry?.(index + 1, attempts - index - 1);
    options.onProgress?.({ bytesTransferred: 0, totalBytes: 0, percent: 0 });
    await wait(delays[Math.min(index, delays.length - 1)] ?? 0);
  }
  return last;
}
