import type { RideRecord } from "@chalte/types";
import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  type DocumentData,
} from "firebase/firestore";

import type { AuthResult } from "@/features/auth/authService";
import { getFirebaseClient } from "@/lib/firebase";

import {
  buildRidePayload,
  dayBounds,
  filterRidesForSearch,
  validateDraft,
  type RideDraft,
  type RideSearchQuery,
  type SearchableRide,
} from "./rideCore";

const RIDES_COLLECTION = "rides";
const DISCOVERY_LIMIT = 50;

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
        "Only verified ride hosts can publish. Your verification is missing or no longer active, or a detail was rejected. Check your verification status and try again.",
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

function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (value && typeof value === "object" && "toDate" in value) {
    return (value as Timestamp).toDate();
  }
  return new Date(Number.NaN);
}

function toRideRecord(id: string, data: DocumentData): RideRecord {
  return {
    id,
    driverId: String(data.driverId ?? ""),
    ...(data.driverName ? { driverName: String(data.driverName) } : {}),
    ...(data.vehicleSummary ? { vehicleSummary: String(data.vehicleSummary) } : {}),
    origin: data.origin,
    destination: data.destination,
    departureAt: toDate(data.departureAt),
    seatsTotal: Number(data.seatsTotal ?? 0),
    seatsAvailable: Number(data.seatsAvailable ?? 0),
    expensePerSeat: Number(data.expensePerSeat ?? 0),
    ...(data.notes ? { notes: String(data.notes) } : {}),
    status: data.status === "cancelled" || data.status === "completed" ? data.status : "published",
  };
}

/**
 * Finds published rides for a search: rides departing on the chosen local day,
 * ordered by departure time, then filtered to the chosen places and seats.
 */
export async function searchRides(search: RideSearchQuery): Promise<AuthResult<RideRecord[]>> {
  const bounds = dayBounds(search.date);
  if (!bounds) {
    return { ok: true, data: [] };
  }
  try {
    const client = getFirebaseClient();
    const snapshot = await getDocs(
      query(
        collection(client.firestore, RIDES_COLLECTION),
        where("departureAt", ">=", Timestamp.fromDate(bounds.start)),
        where("departureAt", "<", Timestamp.fromDate(bounds.end)),
        orderBy("departureAt", "asc"),
        limit(DISCOVERY_LIMIT),
      ),
    );
    const rides = snapshot.docs.map((docSnapshot) =>
      toRideRecord(docSnapshot.id, docSnapshot.data()),
    );
    const matched = filterRidesForSearch(rides as (RideRecord & SearchableRide)[], search);
    return { ok: true, data: matched };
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
