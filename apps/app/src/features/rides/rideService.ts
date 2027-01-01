import type { RideRecord } from "@chalte/types";
import { addDoc, collection, serverTimestamp, Timestamp } from "firebase/firestore";

import type { AuthResult } from "@/features/auth/authService";
import { getFirebaseClient } from "@/lib/firebase";

import { buildRidePayload, validateDraft, type RideDraft, type RideSearchQuery } from "./rideCore";
import {
  getRideFromFirestore,
  RIDES_COLLECTION,
  searchRidesInFirestore,
} from "./rideRepository";

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as { code?: unknown }).code);
  }
  return "";
}

function isNetworkError(error: unknown): boolean {
  return /network|offline|unavailable/i.test(String(error));
}

function failure(title: string, message: string, code: "network" | "unknown" = "unknown") {
  return { ok: false as const, code, title, message };
}

/**
 * Publishes a draft as a `rides` document. Firestore rules are the server-side
 * check: only an approved ride host can create a ride for themselves, with a
 * future departure, 1–6 seats and valid fields. The calling screen guards
 * against double submission while this is in flight.
 */
export async function publishRide(input: {
  uid: string;
  driverName?: string | null;
  draft: RideDraft;
}): Promise<AuthResult<RideRecord>> {
  const errors = validateDraft(input.draft, new Date());
  if (Object.keys(errors).length > 0) {
    return failure(
      "Check your ride details",
      "Some details are missing or invalid. Go back and fix them before publishing.",
    );
  }

  const payload = buildRidePayload(input);
  try {
    const client = getFirebaseClient();
    const ref = await addDoc(collection(client.firestore, RIDES_COLLECTION), {
      ...payload,
      departureAt: Timestamp.fromDate(payload.departureAt),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ok: true,
      data: {
        id: ref.id,
        driverId: payload.driverId,
        ...(payload.driverName ? { driverName: payload.driverName } : {}),
        driverVerified: true,
        vehicleSummary: payload.vehicleSummary,
        origin: payload.origin,
        destination: payload.destination,
        departureAt: payload.departureAt,
        seatsTotal: payload.seatsTotal,
        seatsAvailable: payload.seatsAvailable,
        expensePerSeat: payload.expensePerSeat,
        ...(payload.notes ? { notes: payload.notes } : {}),
        status: "published",
      },
    };
  } catch (error) {
    const code = errorCode(error);
    if (code === "permission-denied") {
      return failure(
        "Couldn't publish this ride",
        "Firestore rejected this ride. Your verification may not be approved yet, or the security rules for rides are out of date (the latest rules add the optional note and host-verification fields) — deploy firebase/firestore.rules and try again.",
      );
    }
    if (isNetworkError(error)) {
      return failure(
        "You appear to be offline",
        "Your ride was not published. Check your connection and try again.",
        "network",
      );
    }
    return failure(
      "Couldn't publish this ride",
      error instanceof Error && error.message ? error.message : "Please try again.",
    );
  }
}

/**
 * Finds available rides for a search: rides departing on the chosen local day,
 * ordered by departure time, then filtered to the chosen places and seats.
 */
export async function searchRides(search: RideSearchQuery): Promise<AuthResult<RideRecord[]>> {
  try {
    const client = getFirebaseClient();
    const rides = await searchRidesInFirestore(client.firestore, search);
    return { ok: true, data: rides };
  } catch (error) {
    const code = errorCode(error);
    if (isNetworkError(error)) {
      return failure(
        "You appear to be offline",
        "Couldn't load rides. Check your connection and try again.",
        "network",
      );
    }
    if (code === "permission-denied") {
      return failure(
        "Couldn't load rides",
        "Sign in again to see rides published on Chalte.",
      );
    }
    return failure(
      "Couldn't load rides",
      error instanceof Error && error.message ? error.message : "Please try again.",
    );
  }
}

/** Loads one ride for the ride-details screen; `null` means it no longer exists. */
export async function getRide(rideId: string): Promise<AuthResult<RideRecord | null>> {
  const id = rideId.trim();
  if (!id) {
    return { ok: true, data: null };
  }
  try {
    const client = getFirebaseClient();
    const ride = await getRideFromFirestore(client.firestore, id);
    return { ok: true, data: ride };
  } catch (error) {
    const code = errorCode(error);
    if (isNetworkError(error)) {
      return failure(
        "You appear to be offline",
        "Couldn't load this ride. Check your connection and try again.",
        "network",
      );
    }
    if (code === "permission-denied") {
      return failure("Couldn't load this ride", "Sign in again to see rides published on Chalte.");
    }
    return failure(
      "Couldn't load this ride",
      error instanceof Error && error.message ? error.message : "Please try again.",
    );
  }
}
