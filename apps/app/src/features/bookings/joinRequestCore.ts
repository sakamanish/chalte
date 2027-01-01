import type { JoinRequestRecord, JoinRequestStatus, RideRecord } from "@chalte/types";

/**
 * Pure join-request rules for the UI: seat limits, contribution totals,
 * whether a ride can be requested right now, and status copy. No React Native
 * or Firebase imports. The server repeats the same checks in
 * firebase/functions/src/joinRequestsCore.ts, which is the source of truth.
 */

export const MIN_SEATS_PER_REQUEST = 1;
export const MAX_SEATS_PER_REQUEST = 6;

/** Same formula as the Cloud Function; keep the two in sync. */
export function joinRequestId(rideId: string, riderId: string): string {
  return `${rideId}__${riderId}`;
}

export function roundRupees(value: number): number {
  return Math.round(value * 100) / 100;
}

export function totalContribution(seats: number, contributionPerSeat: number): number {
  return roundRupees(seats * contributionPerSeat);
}

/** Seat counts a member can ask for, 1..min(available, max). Empty when full. */
export function seatChoices(seatsAvailable: number): number[] {
  const upper = Math.min(
    Math.max(0, Math.floor(Number.isFinite(seatsAvailable) ? seatsAvailable : 0)),
    MAX_SEATS_PER_REQUEST,
  );
  const choices: number[] = [];
  for (let seats = MIN_SEATS_PER_REQUEST; seats <= upper; seats += 1) choices.push(seats);
  return choices;
}

export function clampSeats(value: number, seatsAvailable: number): number {
  const upper = Math.min(Math.max(0, seatsAvailable), MAX_SEATS_PER_REQUEST);
  if (upper < MIN_SEATS_PER_REQUEST) return 0;
  return Math.min(Math.max(MIN_SEATS_PER_REQUEST, Math.round(value)), upper);
}

export type RequestAvailability = { ok: true } | { ok: false; reason: string };

/** Wall-clock milliseconds, read outside render helpers that the linter treats as pure. */
export function currentTimeMs(): number {
  return Date.now();
}

/** Client-side mirror of the server checks, used to explain why the button is off. */
export function requestAvailability(
  ride: RideRecord,
  uid: string | null | undefined,
  nowMs: number,
): RequestAvailability {
  if (!uid) return { ok: false, reason: "Sign in to request a seat." };
  if (ride.driverId === uid) return { ok: false, reason: "This is your ride." };
  if (ride.status === "cancelled") return { ok: false, reason: "This ride was cancelled by the host." };
  if (ride.status === "completed") return { ok: false, reason: "This ride has already been completed." };
  if (ride.status === "in_progress") return { ok: false, reason: "This ride has already started." };
  if (ride.departureAt.getTime() <= nowMs) return { ok: false, reason: "This ride has already departed." };
  if (ride.seatsAvailable < MIN_SEATS_PER_REQUEST) return { ok: false, reason: "This ride is full." };
  return { ok: true };
}

export function requestStatusLabel(status: JoinRequestStatus): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "accepted":
      return "Accepted";
    case "rejected":
      return "Rejected";
    case "cancelled":
      return "Cancelled";
  }
}

export function requestStatusExplanation(status: JoinRequestStatus): string {
  switch (status) {
    case "pending":
      return "Waiting for the host to respond.";
    case "accepted":
      return "The host accepted your request.";
    case "rejected":
      return "The host declined this request.";
    case "cancelled":
      return "You cancelled this request.";
  }
}

export function isActiveRequestStatus(status: JoinRequestStatus): boolean {
  return status === "pending" || status === "accepted";
}

export type JoinedSectionKey =
  | "upcoming"
  | "in_progress"
  | "completed"
  | "rejected"
  | "cancelled";

export const JOINED_SECTIONS: { key: JoinedSectionKey; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
  { key: "rejected", label: "Rejected requests" },
  { key: "cancelled", label: "Cancelled" },
];

/**
 * Which Joined Rides section a request belongs to: ride lifecycle first, with
 * rejected requests kept visible even after the ride ends, and a member's own
 * cancellation under Cancelled.
 */
export function joinedSectionOf(
  request: Pick<JoinRequestRecord, "status">,
  ride: Pick<RideRecord, "status"> | null,
): JoinedSectionKey {
  if (request.status === "cancelled") return "cancelled";
  if (request.status === "rejected") return "rejected";
  if (!ride) return "cancelled";
  if (ride.status === "published") return "upcoming";
  if (ride.status === "in_progress") return "in_progress";
  if (ride.status === "completed") return "completed";
  return "cancelled";
}
