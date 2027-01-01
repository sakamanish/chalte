import type { PlaceLocation, RidePlace } from "@chalte/types";

import { rideMatchesSearch, type GeoPoint } from "./routeMatching.ts";

/**
 * Pure publish-ride rules: field validation, payload building and the ride
 * discovery filter. No React Native or Firebase imports so it can run in unit
 * tests under plain Node and is shared by the publish flow and search.
 */

export const RIDE_MIN_SEATS = 1;
export const RIDE_MAX_SEATS = 6;
export const RIDE_MAX_CONTRIBUTION = 50000;
export const RIDE_MAX_NOTES = 300;
export const RIDE_MAX_VEHICLE_SUMMARY = 160;

/**
 * Proposed contribution policy (no fare policy existed in the project):
 * Rs 2 per kilometre of road distance per seat, rounded to the nearest Rs 10,
 * with a Rs 10 floor, capped at RIDE_MAX_CONTRIBUTION. Change this one value
 * to retune every suggestion; members can always edit the amount.
 */
export const RIDE_CONTRIBUTION_RATE_PER_KM = 2;
export const RIDE_CONTRIBUTION_ROUND_TO = 10;
export const RIDE_CONTRIBUTION_MIN_SUGGESTED = 10;

/** Suggested contribution for a road distance in km, or null when unknown. */
export function suggestContributionForDistance(distanceKm: number | null): number | null {
  if (distanceKm === null || !Number.isFinite(distanceKm) || distanceKm <= 0) return null;
  const rounded = (distanceKm * RIDE_CONTRIBUTION_RATE_PER_KM) / RIDE_CONTRIBUTION_ROUND_TO;
  const rupees = Math.round(rounded) * RIDE_CONTRIBUTION_ROUND_TO;
  return Math.min(RIDE_MAX_CONTRIBUTION, Math.max(RIDE_CONTRIBUTION_MIN_SUGGESTED, rupees));
}

/** "147 km" for long trips, "7.4 km" under 10 km. */
export function formatDistanceKm(distanceKm: number): string {
  return distanceKm >= 10 ? `${Math.round(distanceKm)} km` : `${distanceKm.toFixed(1)} km`;
}

export const VEHICLE_TYPES = ["Hatchback", "Sedan", "SUV", "MUV", "Other"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const PUBLISH_STEPS = [
  { key: "route", title: "Route", short: "Route" },
  { key: "vehicle", title: "Vehicle", short: "Vehicle" },
  { key: "details", title: "Trip details", short: "Details" },
  { key: "review", title: "Review", short: "Review" },
] as const;
export type PublishStepKey = (typeof PUBLISH_STEPS)[number]["key"];

export interface RideVehicleDetails {
  /** Empty until the ride host picks one. */
  type: VehicleType | "";
  make: string;
  model: string;
  registrationNumber: string;
}

export type PublishField =
  | "origin"
  | "destination"
  | "vehicleType"
  | "vehicleMake"
  | "vehicleModel"
  | "registrationNumber"
  | "date"
  | "time"
  | "seats"
  | "contribution"
  | "notes";

export type PublishErrors = Partial<Record<PublishField, string>>;

export interface RideDraft {
  origin: PlaceLocation | null;
  destination: PlaceLocation | null;
  vehicle: RideVehicleDetails;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Local 24-hour clock, HH:MM. */
  time: string;
  /** Whole seats offered; NaN when the input is not a number. */
  seats: number;
  /** Whole rupees requested from each co-traveller; NaN when not a number. */
  contribution: number;
  notes: string;
}

export interface RidePayload {
  driverId: string;
  driverName?: string;
  driverVerified: true;
  vehicleSummary: string;
  origin: RidePlace;
  destination: RidePlace;
  departureAt: Date;
  seatsTotal: number;
  seatsAvailable: number;
  expensePerSeat: number;
  notes?: string;
  status: "published";
}

// Same pattern as firebase/firestore.rules `isValidVehicle`.
const REGISTRATION_PATTERN =
  /^(?:[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{1,4}|[0-9]{2}BH[0-9]{4}[A-Z]{1,2})$/;

export function normalizeRegistrationNumber(value: string): string {
  return value.toUpperCase().replace(/[\s-]+/g, "");
}

export function isValidRegistrationNumber(value: string): boolean {
  return REGISTRATION_PATTERN.test(normalizeRegistrationNumber(value));
}

/** Parses a whole, non-negative number typed by the member; NaN when invalid. */
export function parseWholeNumber(text: string): number {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return Number.NaN;
  return Number.parseInt(trimmed, 10);
}

export function isValidTime(time: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

export function isValidIsoDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
  );
}

/** Combines a local YYYY-MM-DD date and HH:MM time into a local Date, or null. */
export function combineDateAndTime(date: string, time: string): Date | null {
  if (!isValidIsoDate(date) || !isValidTime(time)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = time.trim().split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

export function localIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** First comma-separated part of a place name, e.g. "Pune" from "Pune, Maharashtra". */
export function cityFromPlaceName(name: string): string {
  const first = name.split(",")[0]?.trim() ?? "";
  return (first || name.trim()).slice(0, 80);
}

export function normalizeCity(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function toRidePlace(place: PlaceLocation): RidePlace {
  return {
    id: place.id,
    name: place.name,
    address: place.address,
    latitude: place.latitude,
    longitude: place.longitude,
    source: place.source,
    city: cityFromPlaceName(place.name),
  };
}

function samePlace(a: PlaceLocation, b: PlaceLocation): boolean {
  return (
    (a.id !== "" && a.id === b.id) ||
    (Math.abs(a.latitude - b.latitude) < 1e-5 && Math.abs(a.longitude - b.longitude) < 1e-5)
  );
}

export function validateRoute(
  origin: PlaceLocation | null,
  destination: PlaceLocation | null,
): PublishErrors {
  const errors: PublishErrors = {};
  if (!origin) {
    errors.origin = "Choose where the ride starts.";
  }
  if (!destination) {
    errors.destination = "Choose where the ride ends.";
  }
  if (origin && destination && samePlace(origin, destination)) {
    errors.destination = "Destination should be different from the starting point.";
  }
  return errors;
}

export function validateVehicle(vehicle: RideVehicleDetails): PublishErrors {
  const errors: PublishErrors = {};
  if (!(VEHICLE_TYPES as readonly string[]).includes(vehicle.type)) {
    errors.vehicleType = "Choose a vehicle type.";
  }
  const make = vehicle.make.trim();
  if (make.length < 2 || make.length > 40) {
    errors.vehicleMake = "Enter the vehicle make (2–40 characters).";
  }
  const model = vehicle.model.trim();
  if (model.length < 1 || model.length > 40) {
    errors.vehicleModel = "Enter the vehicle model.";
  }
  if (!isValidRegistrationNumber(vehicle.registrationNumber)) {
    errors.registrationNumber = "Enter a valid registration number, e.g. MH12AB1234.";
  }
  return errors;
}

export function validateDetails(
  details: Pick<RideDraft, "date" | "time" | "seats" | "contribution" | "notes">,
  now: Date,
): PublishErrors {
  const errors: PublishErrors = {};
  const departure = combineDateAndTime(details.date, details.time);
  if (!departure) {
    if (!isValidIsoDate(details.date)) {
      errors.date = "Choose a travel date.";
    }
    if (!isValidTime(details.time)) {
      errors.time = "Enter a departure time as HH:MM, e.g. 08:30.";
    }
  } else if (departure.getTime() <= now.getTime()) {
    errors.time = "Pick a departure time in the future.";
  }

  if (!Number.isInteger(details.seats)) {
    errors.seats = "Enter how many seats you can offer.";
  } else if (details.seats < RIDE_MIN_SEATS || details.seats > RIDE_MAX_SEATS) {
    errors.seats = `Offer between ${RIDE_MIN_SEATS} and ${RIDE_MAX_SEATS} seats.`;
  }

  if (!Number.isInteger(details.contribution)) {
    errors.contribution = "Enter the amount in whole rupees.";
  } else if (details.contribution < 0) {
    errors.contribution = "Contribution can't be negative.";
  } else if (details.contribution > RIDE_MAX_CONTRIBUTION) {
    errors.contribution = `Contribution can be at most ₹${RIDE_MAX_CONTRIBUTION} per seat.`;
  }

  if (details.notes.trim().length > RIDE_MAX_NOTES) {
    errors.notes = `Keep the note under ${RIDE_MAX_NOTES} characters.`;
  }
  return errors;
}

export function validateDraft(draft: RideDraft, now: Date): PublishErrors {
  return {
    ...validateRoute(draft.origin, draft.destination),
    ...validateVehicle(draft.vehicle),
    ...validateDetails(draft, now),
  };
}

export function validateStep(
  step: PublishStepKey,
  draft: RideDraft,
  now: Date,
): PublishErrors {
  switch (step) {
    case "route":
      return validateRoute(draft.origin, draft.destination);
    case "vehicle":
      return validateVehicle(draft.vehicle);
    case "details":
      return validateDetails(draft, now);
    case "review":
      return validateDraft(draft, now);
  }
}

/** Index into PUBLISH_STEPS of the first step that has an error, or null. */
export function firstInvalidStep(errors: PublishErrors): number | null {
  const groups: PublishStepKey[] = ["route", "vehicle", "details"];
  const fieldsByStep: Record<PublishStepKey, PublishField[]> = {
    route: ["origin", "destination"],
    vehicle: ["vehicleType", "vehicleMake", "vehicleModel", "registrationNumber"],
    details: ["date", "time", "seats", "contribution", "notes"],
    review: [],
  };
  for (let index = 0; index < groups.length; index += 1) {
    if (fieldsByStep[groups[index]].some((field) => Boolean(errors[field]))) {
      return index;
    }
  }
  return null;
}

export function describeVehicleSummary(vehicle: RideVehicleDetails): string {
  const name = `${vehicle.make.trim()} ${vehicle.model.trim()}`.trim();
  return `${vehicle.type} · ${name} · ${normalizeRegistrationNumber(vehicle.registrationNumber)}`.slice(
    0,
    RIDE_MAX_VEHICLE_SUMMARY,
  );
}

/**
 * Firestore-shaped ride document without server timestamps; the service adds
 * `createdAt`/`updatedAt`. Assumes the draft passed validateDraft.
 */
export function buildRidePayload(input: {
  uid: string;
  driverName?: string | null;
  draft: RideDraft;
}): RidePayload {
  const { uid, draft } = input;
  const departureAt = combineDateAndTime(draft.date, draft.time);
  if (!draft.origin || !draft.destination || !departureAt) {
    throw new Error("Ride draft is incomplete.");
  }
  const notes = draft.notes.trim();
  const driverName = (input.driverName ?? "").trim().slice(0, 80);
  return {
    driverId: uid,
    ...(driverName ? { driverName } : {}),
    // Publishing is restricted to approved drivers by Firestore rules.
    driverVerified: true,
    vehicleSummary: describeVehicleSummary(draft.vehicle),
    origin: toRidePlace(draft.origin),
    destination: toRidePlace(draft.destination),
    departureAt,
    seatsTotal: draft.seats,
    seatsAvailable: draft.seats,
    expensePerSeat: draft.contribution,
    ...(notes ? { notes } : {}),
    status: "published",
  };
}

export interface RideSearchQuery {
  from: string;
  to: string;
  date: string;
  seats: number;
  /** Coordinates of the chosen origin, when the member picked a place suggestion. */
  origin?: GeoPoint | null;
  /** Coordinates of the chosen destination, when the member picked a place suggestion. */
  destination?: GeoPoint | null;
}

/** Minimal ride shape the discovery filter reads. */
export interface SearchableRide {
  id: string;
  driverId: string;
  driverName?: string;
  driverVerified?: boolean;
  vehicleSummary?: string;
  origin: { city: string; name: string; latitude?: number; longitude?: number };
  destination: { city: string; name: string; latitude?: number; longitude?: number };
  departureAt: Date;
  seatsTotal: number;
  seatsAvailable: number;
  expensePerSeat: number;
  notes?: string;
  status: string;
}

/** A ride can be shown as available only while published, in the future and with a free seat. */
export function isRideAvailable(
  ride: Pick<SearchableRide, "status" | "departureAt" | "seatsAvailable">,
  now: Date = new Date(),
): boolean {
  const departure = ride.departureAt.getTime();
  return (
    ride.status === "published" &&
    ride.seatsAvailable > 0 &&
    Number.isFinite(departure) &&
    departure > now.getTime()
  );
}

/** Available rides on the chosen local day matching both places and seat count. */
export function filterRidesForSearch<T extends SearchableRide>(
  rides: T[],
  search: RideSearchQuery,
  now: Date = new Date(),
): T[] {
  return rides
    .filter((ride) => isRideAvailable(ride, now))
    .filter((ride) => localIsoDate(ride.departureAt) === search.date)
    .filter((ride) => rideMatchesSearch(ride, search))
    .filter((ride) => ride.seatsAvailable >= Math.max(1, search.seats))
    .sort((a, b) => a.departureAt.getTime() - b.departureAt.getTime());
}

/** Local start and end of a YYYY-MM-DD day, for querying `departureAt`. */
export function dayBounds(date: string): { start: Date; end: Date } | null {
  if (!isValidIsoDate(date)) return null;
  const [year, month, day] = date.split("-").map(Number);
  return {
    start: new Date(year, month - 1, day, 0, 0, 0, 0),
    end: new Date(year, month - 1, day + 1, 0, 0, 0, 0),
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatDeparture(date: Date): string {
  const hours24 = date.getHours();
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]} · ${hours12}:${minutes} ${period}`;
}

export function formatRupees(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export interface TimeParts {
  /** 1–12 on the dial. */
  hour12: number;
  /** 0–59. */
  minute: number;
  period: "AM" | "PM";
}

/** Converts an HH:MM 24-hour string to clock-picker parts; defaults to 9:00 AM. */
export function timeToParts(time: string): TimeParts {
  if (!isValidTime(time)) return { hour12: 9, minute: 0, period: "AM" };
  const [hours, minutes] = time.trim().split(":").map(Number);
  const period: TimeParts["period"] = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return { hour12, minute: minutes, period };
}

/** Converts clock-picker parts to the HH:MM 24-hour string the draft stores. */
export function partsToTime(parts: TimeParts): string {
  const hours = (parts.hour12 % 12) + (parts.period === "PM" ? 12 : 0);
  return `${String(hours).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
}

/** "9:30 AM" for display, or "" when no time is chosen. */
export function formatTime12h(time: string): string {
  if (!isValidTime(time)) return "";
  const [hours, minutes] = time.trim().split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(minutes).padStart(2, "0")} ${period}`;
}
