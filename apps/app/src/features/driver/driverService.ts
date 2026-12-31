import type { AuthFailure, AuthResult } from "@/features/auth/authService";
import type { DriverApplicationInput } from "@chalte/validation";
import { getFirebaseClient } from "@/lib/firebase";
import { extensionForMime, readFileBlob, type PickedFile } from "@/lib/pickDocument";
import { doc, getDoc, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import { ref, uploadBytes } from "firebase/storage";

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

export const LICENCE_MAX_BYTES = 10 * 1024 * 1024;

function storageFailure(error: unknown): AuthFailure {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  if (code === "storage/unauthorized") {
    return {
      ok: false,
      code: "unknown",
      title: "Couldn't upload the licence",
      message:
        "Firebase Storage rejected the licence file (use a JPG, PNG, WebP, HEIC image or PDF under 10 MB). Nothing was saved.",
    };
  }
  if (code === "storage/unauthenticated") {
    return {
      ok: false,
      code: "unknown",
      title: "Session expired",
      message: "Sign in again before uploading your driving licence. Nothing was saved.",
    };
  }
  if (code === "storage/retry-limit-exceeded" || /network|offline|fetch/i.test(String(error))) {
    return {
      ok: false,
      code: "network",
      title: "Connection problem",
      message: "Couldn't upload the licence. Check your internet connection and try again.",
    };
  }
  return {
    ok: false,
    code: "unknown",
    title: "Couldn't upload the licence",
    message: error instanceof Error && error.message ? error.message : "Please try again.",
  };
}

export async function uploadLicenceDocument(
  uid: string,
  file: PickedFile,
): Promise<AuthResult<{ storagePath: string }>> {
  const mimeType = file.mimeType ?? "";
  const allowed = mimeType.startsWith("image/") || mimeType === "application/pdf";
  if (!allowed) {
    return {
      ok: false,
      code: "unknown",
      title: "Unsupported licence file",
      message:
        "Choose a JPG, PNG, WebP or HEIC image or a PDF of your driving licence. Nothing was uploaded.",
    };
  }
  if (file.size !== null && (file.size <= 0 || file.size > LICENCE_MAX_BYTES)) {
    return {
      ok: false,
      code: "unknown",
      title: "Licence file is too large",
      message: "Choose a file under 10 MB. Nothing was uploaded.",
    };
  }

  try {
    const blob = await readFileBlob(file);
    const storagePath = `verificationDocuments/${uid}/licence-${Date.now()}.${extensionForMime(mimeType)}`;
    const storageRef = ref(getFirebaseClient().storage, storagePath);
    await uploadBytes(storageRef, blob, { contentType: mimeType });
    return { ok: true, data: { storagePath } };
  } catch (error) {
    return storageFailure(error);
  }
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
        title: "Couldn't load your driver status",
        message: "Firestore denied access to your driver application. Sign in again and retry.",
      };
    }
    return {
      ok: false,
      code: /network|offline/i.test(String(error)) ? "network" : "unknown",
      title: "Couldn't load your driver status",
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
          title: "Application already submitted",
          message:
            status === "approved"
              ? "Your driver application is already approved. No new application was saved."
              : "Your driver application is already under review. You can update it only if it is rejected.",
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
    // A full overwrite (no merge) lets a rejected applicant resubmit cleanly and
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
      title: "Couldn't submit your application",
      message:
        code === "permission-denied"
          ? "Firestore rejected the application. Check the licence details and try again."
          : error instanceof Error && error.message
            ? error.message
            : "Please try again.",
    };
  }
}
