import type { JoinRequestRecord, JoinRequestStatus, RideRecord } from "@chalte/types";
import { httpsCallable } from "firebase/functions";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
  type DocumentData,
  type Firestore,
} from "firebase/firestore";

import { toDate, toRideRecord } from "@/features/rides/rideRepository";
import { getFirebaseClient } from "@/lib/firebase";

import { joinRequestId } from "./joinRequestCore";

export const JOIN_REQUESTS_COLLECTION = "joinRequests";
export const HOST_REQUESTS_LIMIT = 50;
export const MY_REQUESTS_LIMIT = 50;

export type JoinResult<T> = { ok: true; data: T } | { ok: false; message: string };

export interface JoinRequestWithRide {
  request: JoinRequestRecord;
  ride: RideRecord | null;
}

type RespondAction = "accept" | "reject";

export function callableFailure(error: unknown): JoinResult<never> {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  const rawMessage = error instanceof Error ? error.message : "";
  const serverMessage =
    rawMessage.length > 0 && rawMessage.length <= 200 && !/^functions\//.test(rawMessage)
      ? rawMessage
      : "";

  const knownServerCodes = [
    "functions/invalid-argument",
    "functions/failed-precondition",
    "functions/already-exists",
    "functions/not-found",
    "functions/permission-denied",
  ];
  if (knownServerCodes.includes(code)) {
    return { ok: false, message: serverMessage || "This request could not be completed." };
  }
  if (code === "functions/unauthenticated") {
    return { ok: false, message: "Sign in again to continue." };
  }
  if (code === "functions/unavailable" || /network|offline/i.test(code + rawMessage)) {
    return { ok: false, message: "Check your connection and try again." };
  }
  if (code === "functions/unimplemented" || code === "functions/not-found") {
    return {
      ok: false,
      message: "Join requests are not available right now. Please try again later.",
    };
  }
  return { ok: false, message: "Something went wrong. Please try again." };
}

function toStatus(value: unknown): JoinRequestStatus {
  return value === "accepted" || value === "rejected" || value === "cancelled"
    ? value
    : "pending";
}

export function toJoinRequestRecord(id: string, data: DocumentData): JoinRequestRecord {
  const createdAt = toDate(data.createdAt);
  const updatedAt = toDate(data.updatedAt);
  return {
    id,
    rideId: String(data.rideId ?? ""),
    driverId: String(data.driverId ?? ""),
    riderId: String(data.riderId ?? ""),
    riderName: String(data.riderName ?? "Chalte member"),
    riderVerified: data.riderVerified === true,
    seatsRequested: Number(data.seatsRequested ?? 0),
    contributionPerSeat: Number(data.contributionPerSeat ?? 0),
    totalContribution: Number(data.totalContribution ?? 0),
    status: toStatus(data.status),
    createdAt,
    updatedAt,
    respondedAt: data.respondedAt ? toDate(data.respondedAt) : null,
  };
}

/** Creates the caller's own request. The server validates seats, ride state and duplicates. */
export async function createJoinRequest(
  rideId: string,
  seatsRequested: number,
): Promise<JoinResult<{ status: JoinRequestStatus; seatsRequested: number; totalContribution: number }>> {
  try {
    const call = httpsCallable<
      { rideId: string; seatsRequested: number },
      { status: JoinRequestStatus; seatsRequested: number; totalContribution: number }
    >(getFirebaseClient().functions, "createJoinRequest");
    const response = await call({ rideId, seatsRequested });
    return { ok: true, data: response.data };
  } catch (error) {
    return callableFailure(error);
  }
}

/** Cancels the caller's own pending request. */
export async function cancelJoinRequest(rideId: string): Promise<JoinResult<{ status: "cancelled" }>> {
  try {
    const call = httpsCallable<{ rideId: string }, { status: "cancelled" }>(
      getFirebaseClient().functions,
      "cancelJoinRequest",
    );
    const response = await call({ rideId });
    return { ok: true, data: response.data };
  } catch (error) {
    return callableFailure(error);
  }
}

/** Host-only accept or reject of one incoming request. */
export async function respondToJoinRequest(
  rideId: string,
  riderId: string,
  action: RespondAction,
): Promise<JoinResult<{ status: JoinRequestStatus }>> {
  try {
    const call = httpsCallable<
      { rideId: string; riderId: string; action: RespondAction },
      { status: JoinRequestStatus }
    >(getFirebaseClient().functions, "respondToJoinRequest");
    const response = await call({ rideId, riderId, action });
    return { ok: true, data: response.data };
  } catch (error) {
    return callableFailure(error);
  }
}

function readFailure(error: unknown): JoinResult<never> {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  if (code === "permission-denied") {
    return { ok: false, message: "You don't have access to these requests." };
  }
  if (code === "unavailable" || code === "firestore/unavailable") {
    return { ok: false, message: "Check your connection and try again." };
  }
  return { ok: false, message: "Couldn't load requests. Please try again." };
}

/** The signed-in member's request for one ride, if any. */
export async function fetchJoinRequest(
  rideId: string,
  riderId: string,
): Promise<JoinResult<JoinRequestRecord | null>> {
  try {
    const fs: Firestore = getFirebaseClient().firestore;
    // A direct get of a missing deterministic id is denied by the rules (resource is null), which
    // showed an access error to every rider who had not requested the ride yet. The rider-scoped
    // query is allowed by the rules and returns zero rows instead.
    const snapshot = await getDocs(
      query(
        collection(fs, JOIN_REQUESTS_COLLECTION),
        where("riderId", "==", riderId),
        where("rideId", "==", rideId),
        limit(1),
      ),
    );
    const first = snapshot.docs.find((item) => item.id === joinRequestId(rideId, riderId)) ?? snapshot.docs[0];
    return { ok: true, data: first ? toJoinRequestRecord(first.id, first.data()) : null };
  } catch (error) {
    return readFailure(error);
  }
}

async function fetchRidesFor(requests: JoinRequestRecord[]): Promise<Map<string, RideRecord>> {
  const fs: Firestore = getFirebaseClient().firestore;
  const ids = Array.from(new Set(requests.map((request) => request.rideId))).filter(Boolean);
  const rides = new Map<string, RideRecord>();
  await Promise.all(
    ids.map(async (rideId) => {
      try {
        const snap = await getDoc(doc(fs, "rides", rideId));
        if (snap.exists()) rides.set(rideId, toRideRecord(snap.id, snap.data()));
      } catch {
        // A ride that cannot be read is shown without route details.
      }
    }),
  );
  return rides;
}

async function listRequests(
  field: "driverId" | "riderId",
  uid: string,
  max: number,
): Promise<JoinResult<JoinRequestWithRide[]>> {
  try {
    const fs: Firestore = getFirebaseClient().firestore;
    const snap = await getDocs(
      query(
        collection(fs, JOIN_REQUESTS_COLLECTION),
        where(field, "==", uid),
        orderBy("createdAt", "desc"),
        limit(max),
      ),
    );
    const requests = snap.docs.map((item) => toJoinRequestRecord(item.id, item.data()));
    const rides = await fetchRidesFor(requests);
    return {
      ok: true,
      data: requests.map((request) => ({ request, ride: rides.get(request.rideId) ?? null })),
    };
  } catch (error) {
    return readFailure(error);
  }
}

/** Incoming requests across all of the host's rides, newest first. */
export async function listIncomingRequests(driverId: string): Promise<JoinResult<JoinRequestWithRide[]>> {
  return listRequests("driverId", driverId, HOST_REQUESTS_LIMIT);
}

/** The member's own requests, newest first. */
export async function listMyRequests(riderId: string): Promise<JoinResult<JoinRequestWithRide[]>> {
  return listRequests("riderId", riderId, MY_REQUESTS_LIMIT);
}
