import type { RideRecord, RideStatus } from "@chalte/types";

/**
 * Pure ride-lifecycle helpers for the UI. The server enforces the same
 * transitions in firebase/functions/src/rideLifecycleCore.ts; ride status is
 * separate from join-request status.
 */
export type RideLifecycleAction = "start" | "complete" | "cancel";

export const RIDE_STATUS_ORDER: readonly RideStatus[] = [
  "published",
  "in_progress",
  "completed",
  "cancelled",
];

export const RIDE_STATUS_LABELS: Record<RideStatus, string> = {
  published: "Upcoming",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function rideStatusLabel(status: RideStatus): string {
  return RIDE_STATUS_LABELS[status] ?? "Upcoming";
}

export function rideStatusDescription(status: RideStatus): string {
  switch (status) {
    case "published":
      return "Waiting to depart.";
    case "in_progress":
      return "The ride has started.";
    case "completed":
      return "The ride is finished.";
    case "cancelled":
      return "The host cancelled this ride.";
  }
}

export interface HostRideAction {
  action: RideLifecycleAction;
  label: string;
  confirmLabel: string;
  destructive: boolean;
}

/**
 * Actions the host can take on a ride in its current status:
 * published → start or cancel; in_progress → complete or cancel;
 * completed and cancelled are final.
 */
export function hostActionsFor(
  ride: Pick<RideRecord, "driverId" | "status">,
  uid: string | null | undefined,
): HostRideAction[] {
  if (!uid || ride.driverId !== uid) return [];
  if (ride.status === "published") {
    return [
      { action: "start", label: "Start ride", confirmLabel: "Start ride", destructive: false },
      { action: "cancel", label: "Cancel ride", confirmLabel: "Confirm cancellation", destructive: true },
    ];
  }
  if (ride.status === "in_progress") {
    return [
      { action: "complete", label: "Mark completed", confirmLabel: "Mark completed", destructive: false },
      { action: "cancel", label: "Cancel ride", confirmLabel: "Confirm cancellation", destructive: true },
    ];
  }
  return [];
}

/** Seats held by accepted requests: total minus still-available. */
export function occupiedSeats(ride: Pick<RideRecord, "seatsTotal" | "seatsAvailable">): number {
  return Math.max(0, ride.seatsTotal - ride.seatsAvailable);
}

export type RideStatusFilter = "all" | RideStatus;

export function filterRidesByStatus<T extends { ride: RideRecord }>(
  items: T[],
  filter: RideStatusFilter,
): T[] {
  if (filter === "all") return items;
  return items.filter((item) => item.ride.status === filter);
}

/** Groups items by ride status in lifecycle order; empty groups are omitted. */
export function groupByRideStatus<T extends { ride: RideRecord }>(
  items: T[],
): { status: RideStatus; label: string; items: T[] }[] {
  return RIDE_STATUS_ORDER.map((status) => ({
    status,
    label: rideStatusLabel(status),
    items: items.filter((item) => item.ride.status === status),
  })).filter((group) => group.items.length > 0);
}

/** True when the ride can still be changed or joined: upcoming or in progress. */
export function isRideActive(status: RideStatus): boolean {
  return status === "published" || status === "in_progress";
}
