export type JoinRequestStatus = "pending" | "accepted" | "rejected" | "cancelled";

/**
 * A member's request to join a published ride. One document per (ride, rider)
 * pair, so a member holds at most one request per ride; a rejected or
 * cancelled request can be submitted again and replaces the old record.
 */
export interface JoinRequestRecord {
  id: string;
  rideId: string;
  /** Ride host uid at the time of the request. */
  driverId: string;
  /** Requesting member uid. */
  riderId: string;
  /** Member name snapshot from their profile. */
  riderName: string;
  /** Whether the member held an approved verification at request time. */
  riderVerified: boolean;
  seatsRequested: number;
  contributionPerSeat: number;
  totalContribution: number;
  status: JoinRequestStatus;
  createdAt: Date;
  updatedAt: Date;
  respondedAt: Date | null;
}
