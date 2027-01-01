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
  const db = getFirestore();
  const [snapshot, userSnapshot] = await Promise.all([
    db.collection("drivers").doc(uid).get(),
    db.collection("users").doc(uid).get(),
  ]);
  assertApprovedDriverStatus(snapshot.data()?.status);
  if (userSnapshot.data()?.isActive === false) {
    throw new HttpsError("permission-denied", "Your account is suspended. Contact Chalte support.");
  }
}
