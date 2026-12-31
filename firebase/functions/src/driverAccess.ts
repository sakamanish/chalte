import { getFirestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

export type DriverApplicationStatus = "pending" | "approved" | "rejected" | "suspended";

export function isApprovedDriverStatus(status: unknown): boolean {
  return status === "approved";
}

export function assertApprovedDriverStatus(status: unknown): void {
  if (!isApprovedDriverStatus(status)) {
    throw new HttpsError("permission-denied", "Only approved drivers can publish rides.");
  }
}

export async function assertApprovedDriver(uid: string): Promise<void> {
  const snapshot = await getFirestore().collection("drivers").doc(uid).get();
  assertApprovedDriverStatus(snapshot.data()?.status);
}
