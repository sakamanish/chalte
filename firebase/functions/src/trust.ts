import type { DocumentSnapshot } from "firebase-admin/firestore";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

import {
  blockId,
  evaluateBlock,
  evaluateMemberRating,
  evaluateReport,
  evaluateRideReview,
  evaluateUnblock,
  memberRatingId,
  nextRatingSummary,
  reportId,
  rideReviewId,
  type RatingSummaryState,
  type RideFacts,
} from "./trustCore.js";

const RIDES = "rides";
const JOIN_REQUESTS = "joinRequests";
const USERS = "users";
const DRIVERS = "drivers";
const MEMBER_RATINGS = "memberRatings";
const RATING_SUMMARIES = "ratingSummaries";
const RIDE_REVIEWS = "rideReviews";
const REPORTS = "reports";
const BLOCKS = "blocks";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const RECENT_REVIEWS_LIMIT = 5;

function requireUid(auth: { uid?: string } | undefined): string {
  if (!auth?.uid) {
    throw new HttpsError("unauthenticated", "Sign in to continue.");
  }
  return auth.uid;
}

function requireId(value: unknown, field: string): string {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) {
    throw new HttpsError("invalid-argument", `${field} is not valid.`);
  }
  return value;
}

function raise(decision: { code: string; message: string }): never {
  throw new HttpsError(
    decision.code as ConstructorParameters<typeof HttpsError>[0],
    decision.message,
  );
}

function rideFacts(data: Record<string, unknown> | undefined): RideFacts | null {
  if (!data) return null;
  return {
    driverId: typeof data.driverId === "string" ? data.driverId : undefined,
    status: typeof data.status === "string" ? data.status : undefined,
  };
}

function requestStatus(data: Record<string, unknown> | undefined): string | null {
  return typeof data?.status === "string" ? data.status : null;
}

function summaryState(data: Record<string, unknown> | undefined): RatingSummaryState | null {
  if (!data) return null;
  const ratingSum = typeof data.ratingSum === "number" ? data.ratingSum : 0;
  const ratingsCount = typeof data.ratingsCount === "number" ? data.ratingsCount : 0;
  return { ratingSum, ratingsCount };
}

function displayName(data: Record<string, unknown> | undefined, fallback: string): string {
  const name = data?.name;
  return typeof name === "string" && name.trim() ? name.trim() : fallback;
}

function memberRatingIdFor(rideId: string, raterId: string, targetId: string): string {
  return memberRatingId(rideId, raterId, targetId);
}

function joinRequestId(rideId: string, riderId: string): string {
  return `${rideId}__${riderId}`;
}

/**
 * Rates another member of a completed ride. One rating per (ride, rater, target);
 * the deterministic document id and the in-transaction read make a duplicate
 * submit impossible, and the rating summary is updated in the same transaction.
 */
export const submitMemberRating = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as {
    rideId?: unknown;
    targetId?: unknown;
    rating?: unknown;
    review?: unknown;
  };
  const rideId = requireId(data.rideId, "rideId");
  const targetId = requireId(data.targetId, "targetId");

  const db = getFirestore();
  const ratingRef = db.collection(MEMBER_RATINGS).doc(memberRatingIdFor(rideId, uid, targetId));
  const rideRef = db.collection(RIDES).doc(rideId);
  const raterRequestRef = db.collection(JOIN_REQUESTS).doc(joinRequestId(rideId, uid));
  const targetRequestRef = db.collection(JOIN_REQUESTS).doc(joinRequestId(rideId, targetId));
  const summaryRef = db.collection(RATING_SUMMARIES).doc(targetId);
  const profileRef = db.collection(USERS).doc(uid);

  return db.runTransaction(async (transaction) => {
    const [ratingSnap, rideSnap, raterSnap, targetSnap, summarySnap, profileSnap] =
      (await transaction.getAll(
        ratingRef,
        rideRef,
        raterRequestRef,
        targetRequestRef,
        summaryRef,
        profileRef,
      )) as [
        DocumentSnapshot,
        DocumentSnapshot,
        DocumentSnapshot,
        DocumentSnapshot,
        DocumentSnapshot,
        DocumentSnapshot,
      ];
    const decision = evaluateMemberRating({
      uid,
      ride: rideFacts(rideSnap.data()),
      raterRequestStatus: requestStatus(raterSnap.data()),
      targetId,
      targetRequestStatus: requestStatus(targetSnap.data()),
      existing: ratingSnap.exists,
      rating: data.rating,
      review: data.review,
    });
    if (!decision.ok) raise(decision);

    const now = Timestamp.now();
    const ratingDoc: Record<string, unknown> = {
      rideId,
      raterId: uid,
      raterName: displayName(profileSnap.data(), "Chalte member"),
      targetId: decision.targetId,
      rating: decision.rating,
      createdAt: now,
    };
    if (decision.review) ratingDoc.review = decision.review;
    transaction.set(ratingRef, ratingDoc);

    const summary = nextRatingSummary(summaryState(summarySnap.data()), decision.rating);
    transaction.set(summaryRef, { ...summary, updatedAt: now });

    return {
      id: ratingRef.id,
      rating: decision.rating,
      averageRating: summary.averageRating,
      ratingsCount: summary.ratingsCount,
    };
  });
});

/** Reviews the ride itself (separate from member ratings); one per (ride, author). */
export const submitRideReview = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as { rideId?: unknown; rating?: unknown; comment?: unknown };
  const rideId = requireId(data.rideId, "rideId");

  const db = getFirestore();
  const reviewRef = db.collection(RIDE_REVIEWS).doc(rideReviewId(rideId, uid));
  const rideRef = db.collection(RIDES).doc(rideId);
  const authorRequestRef = db.collection(JOIN_REQUESTS).doc(joinRequestId(rideId, uid));
  const profileRef = db.collection(USERS).doc(uid);

  return db.runTransaction(async (transaction) => {
    const [reviewSnap, rideSnap, requestSnap, profileSnap] = (await transaction.getAll(
      reviewRef,
      rideRef,
      authorRequestRef,
      profileRef,
    )) as [DocumentSnapshot, DocumentSnapshot, DocumentSnapshot, DocumentSnapshot];
    const decision = evaluateRideReview({
      uid,
      ride: rideFacts(rideSnap.data()),
      authorRequestStatus: requestStatus(requestSnap.data()),
      existing: reviewSnap.exists,
      rating: data.rating,
      comment: data.comment,
    });
    if (!decision.ok) raise(decision);

    const reviewDoc: Record<string, unknown> = {
      rideId,
      authorId: uid,
      authorName: displayName(profileSnap.data(), "Chalte member"),
      rating: decision.rating,
      createdAt: Timestamp.now(),
    };
    if (decision.comment) reviewDoc.comment = decision.comment;
    transaction.set(reviewRef, reviewDoc);
    return { id: reviewRef.id, rating: decision.rating };
  });
});

/**
 * Reports a member. Stored at a deterministic (reporter, reported) id so a
 * second report while one is open is rejected; reports are private to admins
 * and the reporter. An optional linked ride must include both people.
 */
export const reportMember = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as {
    reportedId?: unknown;
    category?: unknown;
    description?: unknown;
    rideId?: unknown;
  };
  const reportedId = requireId(data.reportedId, "reportedId");
  const rideIdProvided = data.rideId !== undefined && data.rideId !== null && data.rideId !== "";
  const rideId = rideIdProvided ? requireId(data.rideId, "rideId") : null;

  const db = getFirestore();
  const reportRef = db.collection(REPORTS).doc(reportId(uid, reportedId));
  const reportedProfileRef = db.collection(USERS).doc(reportedId);
  const rideRef = rideId ? db.collection(RIDES).doc(rideId) : null;
  const reporterRequestRef = rideId
    ? db.collection(JOIN_REQUESTS).doc(joinRequestId(rideId, uid))
    : null;
  const reportedRequestRef = rideId
    ? db.collection(JOIN_REQUESTS).doc(joinRequestId(rideId, reportedId))
    : null;

  return db.runTransaction(async (transaction) => {
    const refs: Parameters<typeof transaction.getAll>[number][] = [reportRef, reportedProfileRef];
    if (rideRef && reporterRequestRef && reportedRequestRef) {
      refs.push(rideRef, reporterRequestRef, reportedRequestRef);
    }
    const snaps = (await transaction.getAll(...refs)) as DocumentSnapshot[];
    const reportSnap = snaps[0] as DocumentSnapshot;
    const reportedSnap = snaps[1] as DocumentSnapshot;
    const rideSnap = rideRef ? snaps[2] : undefined;
    const reporterRequestSnap = reporterRequestRef ? snaps[3] : undefined;
    const reportedRequestSnap = reportedRequestRef ? snaps[4] : undefined;

    const existingStatus = reportSnap.data()?.status;
    const decision = evaluateReport({
      uid,
      reportedId,
      reportedExists: reportedSnap.exists,
      category: data.category,
      description: data.description,
      rideIdProvided,
      ride: rideSnap && rideId ? { ...rideFacts(rideSnap.data()), id: rideId } : null,
      reporterRequestStatus: requestStatus(reporterRequestSnap?.data()),
      reportedRequestStatus: requestStatus(reportedRequestSnap?.data()),
      existingReportStatus: typeof existingStatus === "string" ? existingStatus : null,
    });
    if (!decision.ok) raise(decision);

    const now = Timestamp.now();
    transaction.set(reportRef, {
      reporterId: uid,
      reportedId: decision.reportedId,
      rideId: decision.rideId,
      category: decision.category,
      description: decision.description,
      status: "open",
      createdAt: now,
      updatedAt: now,
    });
    return { id: reportRef.id, status: "open" };
  });
});

/** Blocks a member. One document per (blocker, blocked); no self-block. */
export const blockMember = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as { targetId?: unknown };
  const targetId = requireId(data.targetId, "targetId");

  const db = getFirestore();
  const blockRef = db.collection(BLOCKS).doc(blockId(uid, targetId));
  const targetProfileRef = db.collection(USERS).doc(targetId);

  return db.runTransaction(async (transaction) => {
    const [blockSnap, targetSnap] = (await transaction.getAll(blockRef, targetProfileRef)) as [
      DocumentSnapshot,
      DocumentSnapshot,
    ];
    const decision = evaluateBlock({
      uid,
      targetId,
      targetExists: targetSnap.exists,
      existing: blockSnap.exists,
    });
    if (!decision.ok) raise(decision);
    transaction.set(blockRef, {
      blockerId: uid,
      blockedId: decision.targetId,
      createdAt: Timestamp.now(),
    });
    return { blocked: true, targetId: decision.targetId };
  });
});

/** Removes one of the caller's own blocks. */
export const unblockMember = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as { targetId?: unknown };
  const targetId = requireId(data.targetId, "targetId");

  const db = getFirestore();
  const blockRef = db.collection(BLOCKS).doc(blockId(uid, targetId));

  return db.runTransaction(async (transaction) => {
    const blockSnap = await transaction.get(blockRef);
    const blockerId = blockSnap.data()?.blockerId;
    const decision = evaluateUnblock({
      uid,
      existing: blockSnap.exists ? { blockerId: typeof blockerId === "string" ? blockerId : "" } : null,
    });
    if (!decision.ok) raise(decision);
    transaction.delete(blockRef);
    return { blocked: false, targetId };
  });
});

/**
 * Public profile view for the member profile screen: name, verified badge,
 * rating summary, the five most recent written reviews and whether the caller
 * has blocked this member. Private report documents are never returned here.
 */
export const getMemberProfile = onCall(async (request) => {
  const uid = requireUid(request.auth);
  const data = (request.data ?? {}) as { memberId?: unknown };
  const memberId = requireId(data.memberId, "memberId");

  const db = getFirestore();
  const [userSnap, driverSnap, summarySnap, blockSnap, ratingsSnap] = await Promise.all([
    db.collection(USERS).doc(memberId).get(),
    db.collection(DRIVERS).doc(memberId).get(),
    db.collection(RATING_SUMMARIES).doc(memberId).get(),
    db.collection(BLOCKS).doc(blockId(uid, memberId)).get(),
    db
      .collection(MEMBER_RATINGS)
      .where("targetId", "==", memberId)
      .orderBy("createdAt", "desc")
      .limit(RECENT_REVIEWS_LIMIT)
      .get(),
  ]);
  if (!userSnap.exists) {
    throw new HttpsError("not-found", "This member no longer exists.");
  }

  const profile = userSnap.data() ?? {};
  const summary = summarySnap.data();
  const recentReviews = ratingsSnap.docs
    .map((doc) => {
      const rating = doc.data();
      const createdAt = rating.createdAt;
      const iso =
        createdAt instanceof Timestamp
          ? createdAt.toDate().toISOString()
          : createdAt instanceof Date
            ? createdAt.toISOString()
            : "";
      return {
        id: doc.id,
        rating: typeof rating.rating === "number" ? rating.rating : 0,
        review: typeof rating.review === "string" ? rating.review : "",
        raterName: typeof rating.raterName === "string" ? rating.raterName : "Chalte member",
        createdAt: iso,
      };
    })
    .filter((review) => review.review.length > 0);

  return {
    uid: memberId,
    name: displayName(profile, "Chalte member"),
    photoURL: typeof profile.photoURL === "string" ? profile.photoURL : null,
    verified: driverSnap.data()?.status === "approved",
    averageRating: typeof summary?.averageRating === "number" ? summary.averageRating : 0,
    ratingsCount: typeof summary?.ratingsCount === "number" ? summary.ratingsCount : 0,
    recentReviews,
    blockedByMe: blockSnap.exists,
  };
});

