import type { AuthFailure, AuthResult } from "@/features/auth/authService";
import { getFirebaseClient } from "@/lib/firebase";
import type { PickedFile } from "@/lib/pickDocument";
import { uploadDocumentFile } from "@/lib/uploadDocument";
import {
  extensionForMime,
  uploadWithRetry,
  validateProfilePhoto,
  type UploadFailure,
} from "@/lib/uploadCore";
import { getDownloadURL, ref } from "firebase/storage";

export { PROFILE_PHOTO_MAX_BYTES } from "@/lib/uploadCore";

function photoFailure(failure: UploadFailure): AuthFailure {
  if (failure.code === "too_large") {
    return { ok: false, code: "unknown", title: "Photo is too large", message: failure.message };
  }
  if (failure.code === "unsupported_type") {
    return { ok: false, code: "unknown", title: "Use an image for your photo", message: failure.message };
  }
  if (failure.code === "network") {
    return { ok: false, code: "network", title: "Connection problem", message: failure.message };
  }
  if (failure.code === "unauthenticated" || failure.code === "unauthorized") {
    return { ok: false, code: "unknown", title: "Session expired", message: failure.message };
  }
  return {
    ok: false,
    code: "unknown",
    title: "Couldn't upload the profile photo",
    message: failure.message,
  };
}

export async function uploadProfilePhoto(
  uid: string,
  file: PickedFile,
): Promise<AuthResult<{ photoURL: string }>> {
  const validated = validateProfilePhoto({
    mimeType: file.mimeType,
    fileName: file.name,
    size: file.size,
  });
  if (!validated.ok) {
    return photoFailure(validated.failure);
  }

  const storagePath = `profilePhotos/${uid}/avatar-${Date.now()}.${extensionForMime(validated.mimeType)}`;
  const upload = await uploadWithRetry((onProgress) =>
    uploadDocumentFile({
      storagePath,
      mimeType: validated.mimeType,
      file,
      onProgress,
    }),
  );
  if (!upload.ok) {
    return photoFailure(upload);
  }

  try {
    const photoURL = await getDownloadURL(ref(getFirebaseClient().storage, storagePath));
    return { ok: true, data: { photoURL } };
  } catch (error) {
    return {
      ok: false,
      code: /network|offline/i.test(String(error)) ? "network" : "unknown",
      title: "Couldn't finish saving the profile photo",
      message: "The photo was uploaded but its link couldn't be read. Check your connection and try again.",
    };
  }
}
