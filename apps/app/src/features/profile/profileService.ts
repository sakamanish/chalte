import type { AuthFailure, AuthResult } from "@/features/auth/authService";
import { getFirebaseClient } from "@/lib/firebase";
import { extensionForMime, readFileBlob, type PickedFile } from "@/lib/pickDocument";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";

export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

function storageFailure(error: unknown, subject: string): AuthFailure {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  if (code === "storage/unauthorized") {
    return {
      ok: false,
      code: "unknown",
      title: `Couldn't upload the ${subject}`,
      message: `Firebase Storage rejected the ${subject} (wrong file type, too large, or session expired). Nothing was uploaded.`,
    };
  }
  if (code === "storage/unauthenticated") {
    return {
      ok: false,
      code: "unknown",
      title: "Session expired",
      message: `Sign in again before uploading your ${subject}. Nothing was uploaded.`,
    };
  }
  if (code === "storage/retry-limit-exceeded" || /network|offline|fetch/i.test(String(error))) {
    return {
      ok: false,
      code: "network",
      title: "Connection problem",
      message: `Couldn't upload the ${subject}. Check your internet connection and try again.`,
    };
  }
  return {
    ok: false,
    code: "unknown",
    title: `Couldn't upload the ${subject}`,
    message: error instanceof Error && error.message ? error.message : "Please try again.",
  };
}

export async function uploadProfilePhoto(
  uid: string,
  file: PickedFile,
): Promise<AuthResult<{ photoURL: string }>> {
  const mimeType = file.mimeType ?? "image/jpeg";
  if (!mimeType.startsWith("image/")) {
    return {
      ok: false,
      code: "unknown",
      title: "Use an image for your photo",
      message: "Choose a JPG, PNG, WebP or HEIC image. Nothing was uploaded.",
    };
  }
  if (file.size !== null && file.size > PROFILE_PHOTO_MAX_BYTES) {
    return {
      ok: false,
      code: "unknown",
      title: "Photo is too large",
      message: "Choose an image under 5 MB. Nothing was uploaded.",
    };
  }

  try {
    const blob = await readFileBlob(file);
    const storageRef = ref(
      getFirebaseClient().storage,
      `profilePhotos/${uid}/avatar-${Date.now()}.${extensionForMime(mimeType)}`,
    );
    await uploadBytes(storageRef, blob, { contentType: mimeType });
    const photoURL = await getDownloadURL(storageRef);
    return { ok: true, data: { photoURL } };
  } catch (error) {
    return storageFailure(error, "profile photo");
  }
}
