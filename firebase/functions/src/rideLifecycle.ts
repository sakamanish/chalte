import type { DocumentSnapshot } from "firebase-admin/firestore";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

import { evaluateRideTransition } from "./rideLifecycleCore.js";

const REGION = process.env.FUNCTIONS_REGION ?? "asia-south1";

const RIDES = "rides";
const JOIN_REQUESTS = "joinRequests";
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Host-only ride lifecycle: start (published → in_progress), complete
 * (in_progress → completed) and cancel (published or in_progress → cancelled).
 *
 * One transaction reads the ride and, for cancel, its pending join requests,
 * then updates the ride status and marks every pending request cancelled.
 * Accepted requests are kept as the historical record; the cancelled ride
 * status is what members see. A repeated or invalid transition (for example a
 * second cancel) fails before any write, so duplicate cancels change nothing.
 */
export const updateRideStatus = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError("unauthenticated", "Sign in to continue.");
  }
  const data = (request.data ?? {}) as { rideId?: unknown; action?: unknown };
  if (typeof data.rideId !== "string" || !ID_PATTERN.test(data.rideId)) {
    throw new HttpsError("invalid-argument", "rideId is not valid.");
  }
  const rideId = data.rideId;
  const db = getFirestore();
  const rideRef = db.collection(RIDES).doc(rideId);

  return db.runTransaction(async (transaction) => {
    const rideSnap = (await transaction.get(rideRef)) as DocumentSnapshot;
    const rideData = rideSnap.exists ? rideSnap.data() : undefined;
    const decision = evaluateRideTransition({
      uid,
      ride: rideData
        ? {
            driverId: typeof rideData.driverId === "string" ? rideData.driverId : undefined,
            status: typeof rideData.status === "string" ? rideData.status : undefined,
          }
        : null,
      action: data.action,
    });
    if (!decision.ok) {
      throw new HttpsError(
        decision.code as ConstructorParameters<typeof HttpsError>[0],
        decision.message,
      );
    }

    const now = Timestamp.now();
    const cancelledRequestIds: string[] = [];
    if (decision.cancelPendingRequests) {
      const pending = await transaction.get(
        db
          .collection(JOIN_REQUESTS)
          .where("rideId", "==", rideId)
          .where("status", "==", "pending"),
      );
      for (const requestDoc of pending.docs) {
        cancelledRequestIds.push(requestDoc.id);
        transaction.update(requestDoc.ref, { status: "cancelled", updatedAt: now });
      }
    }

    transaction.update(rideRef, {
      status: decision.to,
      updatedAt: now,
      [`${decision.to}At`]: now,
    });

    return {
      rideId,
      status: decision.to,
      cancelledRequestIds,
    };
  });
});
