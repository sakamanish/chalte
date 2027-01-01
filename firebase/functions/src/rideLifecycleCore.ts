/**
 * Pure ride lifecycle rules used by the updateRideStatus Cloud Function.
 * Status is kept separate from join-request status: cancelling a ride cancels
 * its pending requests, accepted requests stay as the historical record.
 */

export type RideStatus = "published" | "in_progress" | "completed" | "cancelled";
export type RideAction = "start" | "complete" | "cancel";

export type RideErrorCode = "invalid-argument" | "not-found" | "permission-denied" | "failed-precondition";

export type RideDecision =
  | { ok: true; from: RideStatus; to: RideStatus; cancelPendingRequests: boolean }
  | { ok: false; code: RideErrorCode; message: string };

export const RIDE_ACTIONS: readonly RideAction[] = ["start", "complete", "cancel"];

/** The only allowed transitions: from-status per action and the resulting status. */
export const RIDE_TRANSITIONS: Record<RideAction, { from: RideStatus[]; to: RideStatus }> = {
  start: { from: ["published"], to: "in_progress" },
  complete: { from: ["in_progress"], to: "completed" },
  cancel: { from: ["published", "in_progress"], to: "cancelled" },
};

export function isRideAction(value: unknown): value is RideAction {
  return value === "start" || value === "complete" || value === "cancel";
}

export function isRideStatus(value: unknown): value is RideStatus {
  return (
    value === "published" ||
    value === "in_progress" ||
    value === "completed" ||
    value === "cancelled"
  );
}

const STATUS_LABEL: Record<RideStatus, string> = {
  published: "upcoming",
  in_progress: "in progress",
  completed: "completed",
  cancelled: "cancelled",
};

function invalidMessage(action: RideAction, from: RideStatus): string {
  if (action === "cancel") {
    if (from === "cancelled") return "This ride is already cancelled.";
    return "Completed rides can't be cancelled.";
  }
  if (action === "start") {
    if (from === "in_progress") return "This ride has already started.";
    if (from === "cancelled") return "Cancelled rides can't be started.";
    return "Completed rides can't be started.";
  }
  if (from === "completed") return "This ride is already completed.";
  if (from === "cancelled") return "Cancelled rides can't be completed.";
  return "Start the ride before marking it completed.";
}

export function canTransitionRide(from: RideStatus, to: RideStatus): boolean {
  return (Object.keys(RIDE_TRANSITIONS) as RideAction[]).some(
    (action) => RIDE_TRANSITIONS[action].to === to && RIDE_TRANSITIONS[action].from.includes(from),
  );
}

export function evaluateRideTransition(input: {
  uid: string;
  ride: { driverId?: string; status?: string } | null;
  action: unknown;
}): RideDecision {
  const { uid, ride, action } = input;
  if (!isRideAction(action)) {
    return { ok: false, code: "invalid-argument", message: "Unknown ride action." };
  }
  if (!ride) {
    return { ok: false, code: "not-found", message: "This ride no longer exists." };
  }
  if (ride.driverId !== uid) {
    return { ok: false, code: "permission-denied", message: "Only the ride host can manage this ride." };
  }
  const from: RideStatus = isRideStatus(ride.status) ? ride.status : "published";
  const transition = RIDE_TRANSITIONS[action];
  if (!transition.from.includes(from)) {
    return {
      ok: false,
      code: "failed-precondition",
      message: invalidMessage(action, from),
    };
  }
  return {
    ok: true,
    from,
    to: transition.to,
    cancelPendingRequests: action === "cancel",
  };
}

/** Human label used in messages, e.g. "upcoming". */
export function rideStatusWord(status: RideStatus): string {
  return STATUS_LABEL[status];
}
