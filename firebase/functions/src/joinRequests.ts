import type { DocumentSnapshot } from "firebase-admin/firestore";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

import {
  evaluateAcceptRequest,
  evaluateCancelRequest,
  evaluateCreateRequest,
  evaluateRejectRequest,
  joinRequestId,
  type RideState,
  type RequestState,
} from "./joinRequestsCore.js";
import { evaluateJoinRequestBlock } from "./trustCore.js";

const REGION = process.env.FUNCTIONS_REGION ?? "asia-south1";

const RIDES = "rides";
const JOIN_REQUESTS = "joinRequests";
const USERS = "users";
const DRIVERS = "drivers";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function requireUid(auth: { uid?: string } | undefined): string {
  if (!auth?.uid) {
    throw new HttpsError("unauthenticated", "Sign in to continue.");
  }
  return auth.uid;
}

function requireId(value: unknown, field: string): string {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) {
    throw new HttpsError("invalid-argument", `${field} is not valid.`);
  }
  return value;
}

function rideState(data: Record<string, unknown> | undefined): RideState | null {
  if (!data) return null;
  const departureAt = data.departureAt;
  return {
    driverId: typeof data.driverId === "string" ? data.driverId : undefined,
    status: typeof data.status === "string" ? data.status : undefined,
    departureAtMs: departureAt instanceof Timestamp ? departureAt.toMillis() : undefined,
    seatsAvailable: typeof data.seatsAvailable === "number" ? data.seatsAvailable : undefined,
    expensePerSeat: typeof data.expensePerSeat === "number" ? data.expensePerSeat : undefined,
  };
}

function requestState(data: Record<string, unknown> | undefined): RequestState | null {
  if (!data) return null;
  return {
    riderId: typeof data.riderId === "string" ? data.riderId : undefined,
    status: typeof data.status === "string" ? data.status : undefined,
    seatsRequested: typeof data.seatsRequested === "number" ? data.seatsRequested : undefined,
  };
}

function raise(decision: { code: string; message: string }): never {
  throw new HttpsError(
    decision.code as ConstructorParameters<typeof HttpsError>[0],
    decision.message,
  );
}

/**
 * Creates (or re-creates, after a rejection or cancellation) the caller's own
 * request. The document id is derived from ride and rider, and the ride and
 * existing request are read inside the transaction, so two concurrent submits
 * cannot produce two active requests, a request beyond the available seats, or
 * a request on a ride that just closed.
 */
export const createJoinRequest = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as { rideId?: unknown; seatsRequested?: unknown };
  const rideId = requireId(data.rideId, "rideId");

  const db = getFirestore();
  const rideRef = db.collection(RIDES).doc(rideId);
  const requestRef = db.collection(JOIN_REQUESTS).doc(joinRequestId(rideId, uid));
  const profileRef = db.collection(USERS).doc(uid);
  const driverRef = db.collection(DRIVERS).doc(uid);

  return db.runTransaction(async (transaction) => {
    const [rideSnap, requestSnap, profileSnap, driverSnap] = (await transaction.getAll(
      rideRef,
      requestRef,
      profileRef,
      driverRef,
    )) as [DocumentSnapshot, DocumentSnapshot, DocumentSnapshot, DocumentSnapshot];
    const decision = evaluateCreateRequest({
      uid,
      ride: rideState(rideSnap.data()),
      existing: requestState(requestSnap.data()),
      seatsRequested: data.seatsRequested,
      nowMs: Date.now(),
    });
    if (!decision.ok) raise(decision);

    if (profileSnap.data()?.isActive === false) {
      throw new HttpsError(
        "permission-denied",
        "Your account is suspended, so you can't request to join rides.",
      );
    }

    const driverId = (rideSnap.data()?.driverId as string | undefined) ?? "";
    if (driverId && driverId !== uid) {
      const [riderBlockSnap, hostBlockSnap, hostProfileSnap] = (await transaction.getAll(
        db.collection("blocks").doc(`${uid}__${driverId}`),
        db.collection("blocks").doc(`${driverId}__${uid}`),
        db.collection(USERS).doc(driverId),
      )) as [DocumentSnapshot, DocumentSnapshot, DocumentSnapshot];
      const blockDecision = evaluateJoinRequestBlock({
        riderBlockedHost: riderBlockSnap.exists,
        hostBlockedRider: hostBlockSnap.exists,
      });
      if (!blockDecision.ok) raise(blockDecision);
      if (hostProfileSnap.data()?.isActive === false) {
        throw new HttpsError(
          "failed-precondition",
          "This host is currently unavailable and can't take new requests.",
        );
      }
    }

    const profileName = profileSnap.data()?.name;
    const riderName =
      typeof profileName === "string" && profileName.trim() ? profileName.trim() : "Chalte member";
    const now = Timestamp.now();
    transaction.set(requestRef, {
      rideId,
      driverId,
      riderId: uid,
      riderName,
      riderVerified: driverSnap.data()?.status === "approved",
      seatsRequested: decision.seatsRequested,
      contributionPerSeat: decision.contributionPerSeat,
      totalContribution: decision.totalContribution,
      status: "pending",
      createdAt: now,
      updatedAt: now,
      respondedAt: null,
    });
    return {
      requestId: requestRef.id,
      status: "pending",
      seatsRequested: decision.seatsRequested,
      totalContribution: decision.totalContribution,
    };
  });
});

/** Cancels the caller's own pending request. Accepted requests cannot be cancelled here. */
export const cancelJoinRequest = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as { rideId?: unknown };
  const rideId = requireId(data.rideId, "rideId");

  const db = getFirestore();
  const requestRef = db.collection(JOIN_REQUESTS).doc(joinRequestId(rideId, uid));

  return db.runTransaction(async (transaction) => {
    const snap = await transaction.get(requestRef);
    const decision = evaluateCancelRequest({ uid, request: requestState(snap.data()) });
    if (!decision.ok) raise(decision);
    transaction.update(requestRef, {
      status: "cancelled",
      updatedAt: Timestamp.now(),
    });
    return { requestId: requestRef.id, status: "cancelled" };
  });
});

/**
 * Host-only accept or reject. Accept atomically checks the ride is still open
 * and has enough seats, marks the request accepted and reduces the ride's
 * available seats in one transaction. A repeated accept finds the request no
 * longer pending and changes nothing.
 */
export const respondToJoinRequest = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as { rideId?: unknown; riderId?: unknown; action?: unknown };
  const rideId = requireId(data.rideId, "rideId");
  const riderId = requireId(data.riderId, "riderId");
  const action = data.action;
  if (action !== "accept" && action !== "reject") {
    throw new HttpsError("invalid-argument", "action must be accept or reject.");
  }

  const db = getFirestore();
  const rideRef = db.collection(RIDES).doc(rideId);
  const requestRef = db.collection(JOIN_REQUESTS).doc(joinRequestId(rideId, riderId));

  return db.runTransaction(async (transaction) => {
    const [rideSnap, requestSnap] = (await transaction.getAll(rideRef, requestRef)) as [
      DocumentSnapshot,
      DocumentSnapshot,
    ];
    const input = {
      uid,
      ride: rideState(rideSnap.data()),
      request: requestState(requestSnap.data()),
      nowMs: Date.now(),
    };
    const now = Timestamp.now();

    if (action === "accept") {
      const decision = evaluateAcceptRequest(input);
      if (!decision.ok) raise(decision);
      transaction.update(requestRef, {
        status: "accepted",
        updatedAt: now,
        respondedAt: now,
      });
      transaction.update(rideRef, {
        seatsAvailable: decision.seatsAvailableAfter,
        updatedAt: now,
      });
      return {
        requestId: requestRef.id,
        status: "accepted",
        seatsAvailable: decision.seatsAvailableAfter,
      };
    }

    const decision = evaluateRejectRequest(input);
    if (!decision.ok) raise(decision);
    transaction.update(requestRef, {
      status: "rejected",
      updatedAt: now,
      respondedAt: now,
    });
    return { requestId: requestRef.id, status: "rejected" };
  });
});
