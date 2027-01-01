import type { PlaceLocation } from "./location";

/**
 * Ride lifecycle. "published" is shown as Upcoming; there is no automatic
 * transition on the clock. Only the host moves a ride: published → in_progress
 * ("start"), in_progress → completed ("complete"), and published or
 * in_progress → cancelled ("cancel"). completed and cancelled are final.
 */
export type RideStatus = "published" | "in_progress" | "completed" | "cancelled";

/** A ride endpoint as stored on a ride document: the chosen place plus its city. */
export interface RidePlace extends PlaceLocation {
  /** Short city name used for matching rides in search, e.g. "Pune". */
  city: string;
}

/** The fields a published ride exposes to the app (Firestore timestamps as Dates). */
export interface RideRecord {
  id: string;
  driverId: string;
  driverName?: string;
  /** Snapshot recorded at publish time: the host was an approved (verified) driver. */
  driverVerified?: boolean;
  vehicleSummary?: string;
  origin: RidePlace;
  destination: RidePlace;
  departureAt: Date;
  seatsTotal: number;
  seatsAvailable: number;
  expensePerSeat: number;
  notes?: string;
  status: RideStatus;
}
