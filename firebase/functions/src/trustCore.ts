/**
 * Pure trust & reputation rules used by the Cloud Functions in trust.ts.
 * Eligibility, duplicate prevention and summary maths live here so the
 * server decisions can be reasoned about (and unit tested) without Firestore.
 */

export const REPORT_CATEGORIES = [
  "inappropriate_behaviour",
  "harassment",
  "safety_concern",
  "misleading_profile",
  "no_show",
  "other",
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const MAX_REVIEW_LENGTH = 300;
export const MAX_COMMENT_LENGTH = 500;
export const MAX_REPORT_DESCRIPTION_LENGTH = 500;

export type TrustErrorCode =
  | "invalid-argument"
  | "not-found"
  | "permission-denied"
  | "failed-precondition"
  | "already-exists";

export type TrustDecision<T> = ({ ok: true } & T) | { ok: false; code: TrustErrorCode; message: string };

function fail(code: TrustErrorCode, message: string): { ok: false; code: TrustErrorCode; message: string } {
  return { ok: false, code, message };
}

/** Deterministic document ids: repeats hit the same document, so duplicates are impossible. */
export function memberRatingId(rideId: string, raterId: string, targetId: string): string {
  return `${rideId}__${raterId}__${targetId}`;
}

export function rideReviewId(rideId: string, authorId: string): string {
  return `${rideId}__${authorId}`;
}

export function reportId(reporterId: string, reportedId: string): string {
  return `${reporterId}__${reportedId}`;
}

export function blockId(blockerId: string, blockedId: string): string {
  return `${blockerId}__${blockedId}`;
}

export function isValidStars(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

export function isReportCategory(value: unknown): value is ReportCategory {
  return typeof value === "string" && (REPORT_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Cleans an optional free-text field: undefined/null becomes "", a non-string
 * or text over the limit (after trimming) returns null meaning invalid.
 */
export function cleanOptionalText(value: unknown, maxLength: number): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length > maxLength) return null;
  return trimmed;
}

export interface RideFacts {
  id?: string;
  driverId?: string;
  status?: string;
}

export type ParticipantRole = "host" | "member" | null;

/** A ride participant is its host or a member whose join request was accepted. */
export function participantRole(
  uid: string,
  ride: RideFacts | null,
  joinRequestStatus?: string | null,
): ParticipantRole {
  if (!ride) return null;
  if (ride.driverId === uid) return "host";
  if (joinRequestStatus === "accepted") return "member";
  return null;
}

function rideCompleted(ride: RideFacts | null): boolean {
  return ride !== null && ride.status === "completed";
}

export interface MemberRatingInput {
  uid: string;
  ride: RideFacts | null;
  raterRequestStatus?: string | null;
  targetId: unknown;
  targetRequestStatus?: string | null;
  existing: boolean;
  rating: unknown;
  review: unknown;
}

export function evaluateMemberRating(
  input: MemberRatingInput,
): TrustDecision<{ targetId: string; rating: number; review: string }> {
  const { uid, ride } = input;
  if (!ride) return fail("not-found", "This ride no longer exists.");
  if (!rideCompleted(ride)) {
    return fail("failed-precondition", "Members can be rated only after the ride is completed.");
  }
  if (!participantRole(uid, ride, input.raterRequestStatus)) {
    return fail("permission-denied", "Only members of this ride can rate each other.");
  }
  if (typeof input.targetId !== "string" || input.targetId.length === 0) {
    return fail("invalid-argument", "Choose the member to rate.");
  }
  if (input.targetId === uid) {
    return fail("invalid-argument", "You can't rate yourself.");
  }
  if (!participantRole(input.targetId, ride, input.targetRequestStatus)) {
    return fail("failed-precondition", "You can only rate members who were on the same ride.");
  }
  if (input.existing) {
    return fail("already-exists", "You have already rated this member for this ride.");
  }
  if (!isValidStars(input.rating)) {
    return fail("invalid-argument", "Choose a rating from 1 to 5 stars.");
  }
  const review = cleanOptionalText(input.review, MAX_REVIEW_LENGTH);
  if (review === null) {
    return fail("invalid-argument", `Keep your review to ${MAX_REVIEW_LENGTH} characters or fewer.`);
  }
  return { ok: true, targetId: input.targetId, rating: input.rating, review };
}

export interface RatingSummaryState {
  ratingSum: number;
  ratingsCount: number;
}

/** Adds one rating to a summary and returns the stored fields (average to 2 dp). */
export function nextRatingSummary(
  current: RatingSummaryState | null,
  rating: number,
): { ratingSum: number; ratingsCount: number; averageRating: number } {
  const previousCount = current?.ratingsCount ?? 0;
  const previousSum = current?.ratingSum ?? 0;
  const ratingsCount = previousCount + 1;
  const ratingSum = Math.round((previousSum + rating) * 100) / 100;
  const averageRating = Math.round((ratingSum / ratingsCount) * 100) / 100;
  return { ratingSum, ratingsCount, averageRating };
}

export interface RideReviewInput {
  uid: string;
  ride: RideFacts | null;
  authorRequestStatus?: string | null;
  existing: boolean;
  rating: unknown;
  comment: unknown;
}

export function evaluateRideReview(
  input: RideReviewInput,
): TrustDecision<{ rating: number; comment: string }> {
  const { uid, ride } = input;
  if (!ride) return fail("not-found", "This ride no longer exists.");
  if (!rideCompleted(ride)) {
    return fail("failed-precondition", "Ride reviews open after the ride is completed.");
  }
  if (!participantRole(uid, ride, input.authorRequestStatus)) {
    return fail("permission-denied", "Only members of this ride can review it.");
  }
  if (input.existing) {
    return fail("already-exists", "You have already reviewed this ride.");
  }
  if (!isValidStars(input.rating)) {
    return fail("invalid-argument", "Choose a rating from 1 to 5 stars.");
  }
  const comment = cleanOptionalText(input.comment, MAX_COMMENT_LENGTH);
  if (comment === null) {
    return fail("invalid-argument", `Keep your comment to ${MAX_COMMENT_LENGTH} characters or fewer.`);
  }
  return { ok: true, rating: input.rating, comment };
}

export interface ReportInput {
  uid: string;
  reportedId: unknown;
  reportedExists: boolean;
  category: unknown;
  description: unknown;
  rideIdProvided: boolean;
  ride: RideFacts | null;
  reporterRequestStatus?: string | null;
  reportedRequestStatus?: string | null;
  existingReportStatus?: string | null;
}

export function evaluateReport(
  input: ReportInput,
): TrustDecision<{ reportedId: string; category: ReportCategory; description: string; rideId: string | null }> {
  const { uid } = input;
  if (typeof input.reportedId !== "string" || input.reportedId.length === 0) {
    return fail("invalid-argument", "Choose the member to report.");
  }
  if (input.reportedId === uid) {
    return fail("invalid-argument", "You can't report yourself.");
  }
  if (!input.reportedExists) {
    return fail("not-found", "This member no longer exists.");
  }
  if (!isReportCategory(input.category)) {
    return fail("invalid-argument", "Choose a report category.");
  }
  const description = cleanOptionalText(input.description, MAX_REPORT_DESCRIPTION_LENGTH);
  if (description === null) {
    return fail(
      "invalid-argument",
      `Keep the description to ${MAX_REPORT_DESCRIPTION_LENGTH} characters or fewer.`,
    );
  }
  if (input.rideIdProvided) {
    if (!input.ride) return fail("not-found", "This ride no longer exists.");
    if (
      !participantRole(uid, input.ride, input.reporterRequestStatus) ||
      !participantRole(input.reportedId, input.ride, input.reportedRequestStatus)
    ) {
      return fail("failed-precondition", "You can link a ride only when you both were on it.");
    }
  }
  if (input.existingReportStatus === "open") {
    return fail("already-exists", "You already have an open report about this member.");
  }
  return {
    ok: true,
    reportedId: input.reportedId,
    category: input.category,
    description,
    rideId: input.rideIdProvided ? (input.ride?.id ?? null) : null,
  };
}

export function evaluateBlock(input: {
  uid: string;
  targetId: unknown;
  targetExists: boolean;
  existing: boolean;
}): TrustDecision<{ targetId: string }> {
  if (typeof input.targetId !== "string" || input.targetId.length === 0) {
    return fail("invalid-argument", "Choose the member to block.");
  }
  if (input.targetId === input.uid) {
    return fail("invalid-argument", "You can't block yourself.");
  }
  if (!input.targetExists) {
    return fail("not-found", "This member no longer exists.");
  }
  if (input.existing) {
    return fail("already-exists", "You have already blocked this member.");
  }
  return { ok: true, targetId: input.targetId };
}

export function evaluateUnblock(input: {
  uid: string;
  existing: { blockerId?: string } | null;
}): TrustDecision<{ ok: true }> {
  if (!input.existing) {
    return fail("not-found", "This member is not blocked.");
  }
  if (input.existing.blockerId !== input.uid) {
    return fail("permission-denied", "You can only unblock members you blocked.");
  }
  return { ok: true };
}

/**
 * Blocking is enforced in either direction: a member who has blocked the
 * host, or whom the host has blocked, cannot send a new join request.
 */
export function evaluateJoinRequestBlock(input: {
  riderBlockedHost: boolean;
  hostBlockedRider: boolean;
}): { ok: true } | { ok: false; code: "failed-precondition"; message: string } {
  if (input.riderBlockedHost) {
    return {
      ok: false,
      code: "failed-precondition",
      message: "You blocked this host, so you can't request to join their ride.",
    };
  }
  if (input.hostBlockedRider) {
    return {
      ok: false,
      code: "failed-precondition",
      message: "This host isn't accepting requests from you.",
    };
  }
  return { ok: true };
}
