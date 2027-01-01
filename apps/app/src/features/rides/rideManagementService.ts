import type { RideRecord, RideStatus } from "@chalte/types";
import { httpsCallable } from "firebase/functions";

import { callableFailure, type JoinResult } from "@/features/bookings/joinRequestService";
import { getFirebaseClient } from "@/lib/firebase";

import type { RideLifecycleAction } from "./rideLifecycle";
import { listHostRidesInFirestore } from "./rideRepository";

/**
 * Host-only lifecycle change (start, complete, cancel). The Cloud Function
 * validates ownership and the transition; cancel also marks pending join
 * requests cancelled in the same transaction and returns their ids.
 */
export async function updateRideStatus(
  rideId: string,
  action: RideLifecycleAction,
): Promise<JoinResult<{ status: RideStatus; cancelledRequestIds: string[] }>> {
  try {
    const call = httpsCallable<
      { rideId: string; action: RideLifecycleAction },
      { status: RideStatus; cancelledRequestIds: string[] }
    >(getFirebaseClient().functions, "updateRideStatus");
    const response = await call({ rideId, action });
    return { ok: true, data: response.data };
  } catch (error) {
    return callableFailure(error);
  }
}

/** The signed-in host's own rides for the Published by Me list. */
export async function listHostRides(driverId: string): Promise<JoinResult<RideRecord[]>> {
  try {
    const rides = await listHostRidesInFirestore(getFirebaseClient().firestore, driverId);
    return { ok: true, data: rides };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
    if (code === "unavailable" || code === "firestore/unavailable") {
      return { ok: false, message: "Check your connection and try again." };
    }
    return { ok: false, message: "Couldn't load your published rides. Please try again." };
  }
}
