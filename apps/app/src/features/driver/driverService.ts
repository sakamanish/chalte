import type { AuthFailure, AuthResult } from "@/features/auth/authService";
import type { DriverApplicationInput } from "@chalte/validation";
import { getFirebaseClient } from "@/lib/firebase";
import type { PickedFile } from "@/lib/pickDocument";
import { uploadDocumentFile } from "@/lib/uploadDocument";
import {
  uploadWithRetry,
  validateLicenceFile,
  verificationStoragePath,
  type UploadFailure,
  type UploadProgress,
} from "@/lib/uploadCore";
import { doc, getDoc, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";

export { LICENCE_MAX_BYTES } from "@/lib/uploadCore";

export type DriverStatus = "pending" | "approved" | "rejected" | "suspended";

export interface DriverVehicle {
  make: string;
  model: string;
  registrationNumber: string;
  passengerSeats: number;
}

export interface DriverApplication {
  uid: string;
  licenseNumber: string;
  licenceStoragePath: string;
  vehicle: DriverVehicle;
  status: DriverStatus;
  submittedAt?: Timestamp;
  updatedAt?: Timestamp;
  reviewedAt?: Timestamp;
  reviewedBy?: string;
  reviewNote?: string;
}

export interface UploadLicenceOptions {
  onProgress?: (progress: UploadProgress) => void;
  onRetry?: (retryNumber: number, attemptsLeft: number) => void;
}

function uploadTitle(code: UploadFailure["code"]): string {
  switch (code) {
    case "network":
      return "Connection problem";
    case "unauthenticated":
    case "unauthorized":
      return "Session expired";
    case "too_large":
      return "Licence file is too large";
    case "empty_file":
      return "That file is empty";
    case "unsupported_type":
      return "Unsupported licence file";
    case "missing_file":
      return "File not available";
    default:
      return "Couldn't upload the licence";
  }
}

function licenceFailure(failure: UploadFailure): AuthFailure {
  return {
    ok: false,
    code: failure.code === "network" ? "network" : "unknown",
    title: uploadTitle(failure.code),
    message: failure.message,
  };
}

export async function uploadLicenceDocument(
  uid: string,
  file: PickedFile,
  options: UploadLicenceOptions = {},
): Promise<AuthResult<{ storagePath: string }>> {
  const validated = validateLicenceFile({
    mimeType: file.mimeType,
    fileName: file.name,
    size: file.size,
  });
  if (!validated.ok) {
    return licenceFailure(validated.failure);
  }

  let storagePath: string;
  try {
    storagePath = verificationStoragePath(uid, validated.mimeType);
  } catch (error) {
    return {
      ok: false,
      code: "unknown",
      title: "Couldn't upload the licence",
      message: error instanceof Error ? error.message : "Please try again.",
    };
  }

  const result = await uploadWithRetry(
    (onProgress) =>
      uploadDocumentFile({
        storagePath,
        mimeType: validated.mimeType,
        file,
        onProgress,
      }),
    { onProgress: options.onProgress, onRetry: options.onRetry },
  );

  if (!result.ok) {
    return licenceFailure(result);
  }
  return { ok: true, data: { storagePath } };
}

export async function fetchDriverApplication(
  uid: string,
): Promise<AuthResult<DriverApplication | null>> {
  try {
    const snapshot = await getDoc(doc(getFirebaseClient().firestore, "drivers", uid));
    if (!snapshot.exists()) {
      return { ok: true, data: null };
    }
    return { ok: true, data: { uid, ...(snapshot.data() as Omit<DriverApplication, "uid">) } };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "permission-denied") {
      return {
        ok: false,
        code: "unknown",
        title: "Couldn't load your verification status",
        message: "Firestore denied access to your verification details. Sign in again and retry.",
      };
    }
    return {
      ok: false,
      code: /network|offline/i.test(String(error)) ? "network" : "unknown",
      title: "Couldn't load your verification status",
      message: error instanceof Error && error.message ? error.message : "Please try again.",
    };
  }
}

export async function submitDriverApplication(
  uid: string,
  input: DriverApplicationInput,
  licenceStoragePath: string,
): Promise<AuthResult<DriverApplication>> {
  try {
    const client = getFirebaseClient();
    const driverRef = doc(client.firestore, "drivers", uid);
    const existing = await getDoc(driverRef);
    if (existing.exists()) {
      const status = (existing.data() as { status?: DriverStatus }).status;
      if (status !== "rejected") {
        return {
          ok: false,
          code: "unknown",
          title: "Verification already submitted",
          message:
            status === "approved"
              ? "You are already a verified member. No new application was saved."
              : "Your verification is already under review. You can resubmit only if it is rejected.",
        };
      }
    }

    const application = {
      licenseNumber: input.licenseNumber,
      licenceStoragePath,
      vehicle: input.vehicle,
      status: "pending" as const,
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    // A full overwrite (no merge) lets a rejected member resubmit cleanly and
    // clears any previous review note; rules force status back to pending.
    await setDoc(driverRef, application);
    return {
      ok: true,
      data: {
        uid,
        licenseNumber: input.licenseNumber,
        licenceStoragePath,
        vehicle: input.vehicle,
        status: "pending",
      },
    };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    return {
      ok: false,
      code: "unknown",
      title: "Couldn't submit your verification",
      message:
        code === "permission-denied"
          ? "Firestore rejected the application. Check the licence details and try again."
          : error instanceof Error && error.message
            ? error.message
            : "Please try again.",
    };
  }
}
