/**
 * Pure join-request rules shared by the Cloud Functions in joinRequests.ts.
 * No Firebase imports so the decisions can be reasoned about and unit tested
 * in isolation from Firestore.
 */

export const MIN_SEATS_PER_REQUEST = 1;
export const MAX_SEATS_PER_REQUEST = 6;

export type JoinRequestErrorCode =
  | "invalid-argument"
  | "not-found"
  | "permission-denied"
  | "failed-precondition"
  | "already-exists";

export interface JoinDecisionFailure {
  ok: false;
  code: JoinRequestErrorCode;
  message: string;
}

export type JoinDecision<T> = ({ ok: true } & T) | JoinDecisionFailure;

export interface RideState {
  driverId?: string;
  status?: string;
  departureAtMs?: number;
  seatsAvailable?: number;
  expensePerSeat?: number;
}

export interface RequestState {
  riderId?: string;
  status?: string;
  seatsRequested?: number;
}

/**
 * One request document per ride and rider. The app uses the same formula in
 * apps/app/src/features/bookings/joinRequestCore.ts; keep the two in sync.
 */
export function joinRequestId(rideId: string, riderId: string): string {
  return `${rideId}__${riderId}`;
}

/** Rounds a rupee amount to paise. */
export function roundRupees(value: number): number {
  return Math.round(value * 100) / 100;
}

export function totalContribution(seats: number, contributionPerSeat: number): number {
  return roundRupees(seats * contributionPerSeat);
}

export function isValidSeatCount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_SEATS_PER_REQUEST &&
    value <= MAX_SEATS_PER_REQUEST
  );
}

function fail(code: JoinRequestErrorCode, message: string): JoinDecisionFailure {
  return { ok: false, code, message };
}

function rideIsOpen(ride: RideState, nowMs: number): JoinDecisionFailure | null {
  if (ride.status !== "published") {
    return fail("failed-precondition", "This ride is no longer open.");
  }
  if (typeof ride.departureAtMs !== "number" || ride.departureAtMs <= nowMs) {
    return fail("failed-precondition", "This ride has already departed.");
  }
  return null;
}

export interface CreateRequestInput {
  uid: string;
  ride: RideState | null;
  existing: RequestState | null;
  seatsRequested: unknown;
  nowMs: number;
}

export function evaluateCreateRequest(
  input: CreateRequestInput,
): JoinDecision<{ seatsRequested: number; contributionPerSeat: number; totalContribution: number }> {
  const { uid, ride, existing, seatsRequested, nowMs } = input;
  if (!ride) {
    return fail("not-found", "This ride no longer exists.");
  }
  if (!isValidSeatCount(seatsRequested)) {
    return fail(
      "invalid-argument",
      `Choose between ${MIN_SEATS_PER_REQUEST} and ${MAX_SEATS_PER_REQUEST} seats.`,
    );
  }
  if (ride.driverId === uid) {
    return fail("failed-precondition", "You can't request to join your own ride.");
  }
  const closed = rideIsOpen(ride, nowMs);
  if (closed) return closed;

  const seatsAvailable = typeof ride.seatsAvailable === "number" ? ride.seatsAvailable : 0;
  if (seatsAvailable < MIN_SEATS_PER_REQUEST) {
    return fail("failed-precondition", "This ride is full.");
  }
  if (seatsRequested > seatsAvailable) {
    return fail(
      "failed-precondition",
      `Only ${seatsAvailable} seat${seatsAvailable === 1 ? "" : "s"} left on this ride.`,
    );
  }
  if (existing && (existing.status === "pending" || existing.status === "accepted")) {
    return fail("already-exists", "You already have an active request for this ride.");
  }
  const perSeat = ride.expensePerSeat;
  if (typeof perSeat !== "number" || !Number.isFinite(perSeat) || perSeat < 0) {
    return fail("failed-precondition", "This ride's contribution amount is not set.");
  }
  return {
    ok: true,
    seatsRequested,
    contributionPerSeat: roundRupees(perSeat),
    totalContribution: totalContribution(seatsRequested, perSeat),
  };
}

export interface RespondInput {
  uid: string;
  ride: RideState | null;
  request: RequestState | null;
  nowMs: number;
}

function checkHostAndPending(
  input: RespondInput,
): JoinDecisionFailure | null {
  const { uid, ride, request } = input;
  if (!ride) return fail("not-found", "This ride no longer exists.");
  if (ride.driverId !== uid) {
    return fail("permission-denied", "Only the ride host can manage requests for this ride.");
  }
  if (!request) return fail("not-found", "This request no longer exists.");
  if (request.status !== "pending") {
    return fail("failed-precondition", "This request has already been handled.");
  }
  return null;
}

/** Accept: host only, ride still active, enough seats, pending only. */
export function evaluateAcceptRequest(
  input: RespondInput,
): JoinDecision<{ seatsRequested: number; seatsAvailableAfter: number }> {
  const blocked = checkHostAndPending(input);
  if (blocked) return blocked;
  const { ride, request, nowMs } = input;
  const active = ride as RideState;
  const closed = rideIsOpen(active, nowMs);
  if (closed) return closed;
  const seatsRequested = request?.seatsRequested;
  if (!isValidSeatCount(seatsRequested)) {
    return fail("failed-precondition", "This request's seat count is invalid.");
  }
  const seatsAvailable = typeof active.seatsAvailable === "number" ? active.seatsAvailable : 0;
  if (seatsAvailable < seatsRequested) {
    return fail(
      "failed-precondition",
      `Not enough seats are available: ${seatsAvailable} left, ${seatsRequested} requested.`,
    );
  }
  return { ok: true, seatsRequested, seatsAvailableAfter: seatsAvailable - seatsRequested };
}

/** Reject: host only, pending only. Allowed even after the ride closed. */
export function evaluateRejectRequest(input: RespondInput): JoinDecision<{ seatsRequested: number }> {
  const blocked = checkHostAndPending(input);
  if (blocked) return blocked;
  return { ok: true, seatsRequested: input.request?.seatsRequested ?? 0 };
}

/** Cancel: the requesting member only, pending only. */
export function evaluateCancelRequest(input: {
  uid: string;
  request: RequestState | null;
}): JoinDecision<{ riderId: string }> {
  const { uid, request } = input;
  if (!request) return fail("not-found", "This request no longer exists.");
  if (request.riderId !== uid) {
    return fail("permission-denied", "You can only cancel your own request.");
  }
  if (request.status !== "pending") {
    return fail("failed-precondition", "Only a pending request can be cancelled.");
  }
  return { ok: true, riderId: uid };
}
