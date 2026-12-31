import { ref, uploadBytesResumable } from "firebase/storage";

import { getFirebaseClient } from "./firebase";
import type { PickedFile } from "./pickDocument";
import {
  progressPercent,
  type UploadAttemptResult,
  type UploadFailure,
  type UploadProgress,
} from "./uploadCore";

export interface UploadDocumentRequest {
  storagePath: string;
  mimeType: string;
  file: PickedFile;
  onProgress?: (progress: UploadProgress) => void;
}

function storageSdkFailure(error: unknown): UploadFailure {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  if (code === "storage/unauthenticated") {
    return {
      ok: false,
      code: "unauthenticated",
      message: "Your session has expired. Sign in again, then retry the upload.",
      retryable: false,
    };
  }
  if (code === "storage/unauthorized") {
    return {
      ok: false,
      code: "unauthorized",
      message:
        "Firebase Storage rejected the upload (sign in again, or check the file type and size). Nothing was saved.",
      retryable: false,
    };
  }
  if (code === "storage/invalid-argument" || code === "storage/invalid-root-operation") {
    return {
      ok: false,
      code: "unsupported_type",
      message:
        "Firebase Storage rejected the file. Check it is a supported image or PDF under 10 MB.",
      retryable: false,
    };
  }
  if (code === "storage/retry-limit-exceeded" || /network|offline|fetch/i.test(String(error))) {
    return {
      ok: false,
      code: "network",
      message: "Couldn't reach Firebase Storage. Check your internet connection and try again.",
      retryable: true,
    };
  }
  return {
    ok: false,
    code: "unknown",
    message: error instanceof Error && error.message ? error.message : "The upload failed. Try again.",
    retryable: false,
  };
}

export async function uploadDocumentFile(
  request: UploadDocumentRequest,
): Promise<UploadAttemptResult> {
  const client = getFirebaseClient();
  if (!client.auth.currentUser) {
    return {
      ok: false,
      code: "unauthenticated",
      message: "Your session has expired. Sign in again, then retry the upload.",
      retryable: false,
    };
  }
  const data = request.file.webFile;
  if (!data) {
    return {
      ok: false,
      code: "missing_file",
      message: "The selected file isn't available anymore. Choose it again.",
      retryable: false,
    };
  }

  try {
    const storageRef = ref(client.storage, request.storagePath);
    await new Promise<void>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, data, { contentType: request.mimeType });
      task.on(
        "state_changed",
        (snapshot) => {
          request.onProgress?.({
            bytesTransferred: snapshot.bytesTransferred,
            totalBytes: snapshot.totalBytes,
            percent: progressPercent(snapshot.bytesTransferred, snapshot.totalBytes),
          });
        },
        (error) => reject(error),
        () => resolve(),
      );
    });
    return { ok: true, storagePath: request.storagePath };
  } catch (error) {
    return storageSdkFailure(error);
  }
}
