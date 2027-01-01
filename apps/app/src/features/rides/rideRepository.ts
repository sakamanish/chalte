import type { RideRecord } from "@chalte/types";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
  type DocumentData,
  type Firestore,
} from "firebase/firestore";

import {
  dayBounds,
  filterRidesForSearch,
  type RideSearchQuery,
  type SearchableRide,
} from "./rideCore";

export const RIDES_COLLECTION = "rides";
/**
 * Upper bound on rides read for one search day. Firestore has no geo query
 * here, so the day's rides are fetched in departure order, capped at this
 * limit, and then matched by coordinate proximity on the client. Raising it
 * widens candidate coverage at the cost of more reads per search.
 */
export const DISCOVERY_LIMIT = 200;

/**
 * Upper bound on rides listed in the host's "Published by Me" list. Ride
 * history is bounded; a "load more" cursor can be added when hosts pass it.
 */
export const HOST_RIDES_LIMIT = 50;

export function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (value && typeof value === "object" && "toDate" in value) {
    return (value as Timestamp).toDate();
  }
  return new Date(Number.NaN);
}

export function toRideRecord(id: string, data: DocumentData): RideRecord {
  return {
    id,
    driverId: String(data.driverId ?? ""),
    ...(data.driverName ? { driverName: String(data.driverName) } : {}),
    ...(data.driverVerified === true ? { driverVerified: true } : {}),
    ...(data.vehicleSummary ? { vehicleSummary: String(data.vehicleSummary) } : {}),
    origin: data.origin,
    destination: data.destination,
    departureAt: toDate(data.departureAt),
    seatsTotal: Number(data.seatsTotal ?? 0),
    seatsAvailable: Number(data.seatsAvailable ?? 0),
    expensePerSeat: Number(data.expensePerSeat ?? 0),
    ...(data.notes ? { notes: String(data.notes) } : {}),
    status:
      data.status === "cancelled" || data.status === "completed" || data.status === "in_progress"
        ? data.status
        : "published",
  };
}

/** Host's own rides, newest departure first, bounded by HOST_RIDES_LIMIT. */
export async function listHostRidesInFirestore(
  db: Firestore,
  driverId: string,
): Promise<RideRecord[]> {
  const snapshot = await getDocs(
    query(
      collection(db, RIDES_COLLECTION),
      where("driverId", "==", driverId),
      orderBy("departureAt", "desc"),
      limit(HOST_RIDES_LIMIT),
    ),
  );
  return snapshot.docs.map((item) => toRideRecord(item.id, item.data()));
}

/**
 * Firestore query for discovery: rides departing on the chosen local day,
 * ordered by departure time, capped at DISCOVERY_LIMIT, then filtered to
 * available rides on the chosen places and seats (coordinate proximity, see
 * routeMatching.ts). Throws the raw Firestore error so callers can map it.
 */
export async function searchRidesInFirestore(
  db: Firestore,
  search: RideSearchQuery,
  now: Date = new Date(),
): Promise<RideRecord[]> {
  const bounds = dayBounds(search.date);
  if (!bounds) return [];
  const snapshot = await getDocs(
    query(
      collection(db, RIDES_COLLECTION),
      where("departureAt", ">=", Timestamp.fromDate(bounds.start)),
      where("departureAt", "<", Timestamp.fromDate(bounds.end)),
      orderBy("departureAt", "asc"),
      limit(DISCOVERY_LIMIT),
    ),
  );
  const rides = snapshot.docs.map((docSnapshot) =>
    toRideRecord(docSnapshot.id, docSnapshot.data()),
  );
  return filterRidesForSearch(rides as (RideRecord & SearchableRide)[], search, now);
}

/** Loads one ride by document id; returns null when the ride no longer exists. */
export async function getRideFromFirestore(
  db: Firestore,
  rideId: string,
): Promise<RideRecord | null> {
  const snapshot = await getDoc(doc(db, RIDES_COLLECTION, rideId));
  if (!snapshot.exists()) return null;
  return toRideRecord(snapshot.id, snapshot.data());
}
