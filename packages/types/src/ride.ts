import type { PlaceLocation } from "./location";

export type RideStatus = "published" | "cancelled" | "completed";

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
