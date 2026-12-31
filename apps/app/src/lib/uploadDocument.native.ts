import { File } from "expo-file-system";

import { getFirebaseClient } from "./firebase";
import type { PickedFile } from "./pickDocument";
import {
  buildStorageUploadUrl,
  classifyHttpUploadFailure,
  parseStorageUploadResponse,
  progressPercent,
  type UploadAttemptResult,
  type UploadProgress,
} from "./uploadCore";

export interface UploadDocumentRequest {
  storagePath: string;
  mimeType: string;
  file: PickedFile;
  onProgress?: (progress: UploadProgress) => void;
}

export async function uploadDocumentFile(
  request: UploadDocumentRequest,
): Promise<UploadAttemptResult> {
  const client = getFirebaseClient();
  const user = client.auth.currentUser;
  if (!user) {
    return {
      ok: false,
      code: "unauthenticated",
      message: "Your session has expired. Sign in again, then retry the upload.",
      retryable: false,
    };
  }

  let token: string;
  try {
    token = await user.getIdToken();
  } catch {
    return {
      ok: false,
      code: "network",
      message: "Couldn't confirm your session. Check your internet connection and try again.",
      retryable: true,
    };
  }

  let uploadUrl: string;
  try {
    uploadUrl = buildStorageUploadUrl(client.config.storageBucket, request.storagePath);
  } catch (error) {
    return {
      ok: false,
      code: "unknown",
      message: error instanceof Error ? error.message : "The upload could not be prepared.",
      retryable: false,
    };
  }

  let source: File;
  try {
    source = new File(request.file.uri);
  } catch {
    return {
      ok: false,
      code: "missing_file",
      message: "The selected file isn't available anymore. Choose it again.",
      retryable: false,
    };
  }
  if (source.exists === false) {
    return {
      ok: false,
      code: "missing_file",
      message: "The selected file isn't available anymore. Choose it again.",
      retryable: false,
    };
  }

  try {
    const result = await source.upload(uploadUrl, {
      httpMethod: "POST",
      mimeType: request.mimeType,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": request.mimeType,
      },
      onProgress: (progress) => {
        request.onProgress?.({
          bytesTransferred: progress.bytesSent,
          totalBytes: progress.totalBytes,
          percent: progressPercent(progress.bytesSent, progress.totalBytes),
        });
      },
    });

    if (result.status >= 200 && result.status < 300) {
      const parsed = parseStorageUploadResponse(result.body, request.storagePath);
      if (!parsed.ok) {
        return parsed;
      }
      if (parsed.contentType && parsed.contentType !== request.mimeType) {
        return {
          ok: false,
          code: "invalid_response",
          message: "Firebase Storage saved the file with a different type. Try again.",
          retryable: false,
        };
      }
      return { ok: true, storagePath: request.storagePath };
    }
    return classifyHttpUploadFailure(result.status, result.body);
  } catch (error) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    if (isAbort) {
      return {
        ok: false,
        code: "unknown",
        message: "The upload was cancelled.",
        retryable: false,
      };
    }
    return {
      ok: false,
      code: "network",
      message: "Couldn't reach Firebase Storage. Check your internet connection and try again.",
      retryable: true,
    };
  }
}
