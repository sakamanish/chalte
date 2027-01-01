import type { MemberProfileView, ReportCategory } from "@chalte/types";
import { httpsCallable } from "firebase/functions";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
  type Firestore,
} from "firebase/firestore";

import { callableFailure, type JoinResult } from "@/features/bookings/joinRequestService";
import { toDate } from "@/features/rides/rideRepository";
import { getFirebaseClient } from "@/lib/firebase";

import { memberRatingId, rideReviewId } from "./trustCore";

export const MEMBER_RATINGS_COLLECTION = "memberRatings";
export const RATING_SUMMARIES_COLLECTION = "ratingSummaries";
export const RIDE_REVIEWS_COLLECTION = "rideReviews";
export const BLOCKS_COLLECTION = "blocks";
export const RECENT_RATINGS_LIMIT = 5;
export const RIDE_REVIEWS_LIMIT = 10;
export const BLOCKED_MEMBERS_LIMIT = 50;

export type MemberRating = {
  id: string;
  raterId: string;
  raterName: string;
  rating: number;
  review: string;
  createdAt: Date;
};

export type BlockedMember = {
  id: string;
  blockedId: string;
  createdAt: Date;
};

export type RideReview = {
  id: string;
  authorId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: Date;
};

function readFailure(error: unknown): JoinResult<never> {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  if (code === "permission-denied") {
    return { ok: false, message: "You don't have access to this information." };
  }
  if (code === "unavailable" || code === "firestore/unavailable") {
    return { ok: false, message: "Check your connection and try again." };
  }
  return { ok: false, message: "Couldn't load this right now. Please try again." };
}

async function callTrust<Input, Output>(
  name: string,
  input: Input,
): Promise<JoinResult<Output>> {
  try {
    const call = httpsCallable<Input, Output>(getFirebaseClient().functions, name);
    const response = await call(input);
    return { ok: true, data: response.data };
  } catch (error) {
    return callableFailure(error);
  }
}

/** Rate another member of a completed ride (1-5 stars + optional short review). */
export function submitMemberRating(input: {
  rideId: string;
  targetId: string;
  rating: number;
  review: string;
}): Promise<JoinResult<{ rating: number; averageRating: number; ratingsCount: number }>> {
  return callTrust("submitMemberRating", input);
}

/** Review a completed ride (1-5 stars + optional comment). */
export function submitRideReview(input: {
  rideId: string;
  rating: number;
  comment: string;
}): Promise<JoinResult<{ id: string; rating: number }>> {
  return callTrust("submitRideReview", input);
}

/** Report a member; the report is private to admins and the reporter. */
export function reportMember(input: {
  reportedId: string;
  category: ReportCategory;
  description: string;
  rideId?: string;
}): Promise<JoinResult<{ id: string; status: "open" }>> {
  return callTrust("reportMember", input);
}

export function blockMember(targetId: string): Promise<JoinResult<{ blocked: boolean }>> {
  return callTrust("blockMember", { targetId });
}

export function unblockMember(targetId: string): Promise<JoinResult<{ blocked: boolean }>> {
  return callTrust("unblockMember", { targetId });
}

/** Public member profile: rating summary, recent reviews, blocked-by-me flag. */
export function getMemberProfile(memberId: string): Promise<JoinResult<MemberProfileView>> {
  return callTrust("getMemberProfile", { memberId });
}

/** The caller's own rating summary (zeros when nobody has rated them yet). */
export async function fetchRatingSummary(uid: string): Promise<JoinResult<{ averageRating: number; ratingsCount: number }>> {
  try {
    const fs: Firestore = getFirebaseClient().firestore;
    const snap = await getDoc(doc(fs, RATING_SUMMARIES_COLLECTION, uid));
    const data = snap.data();
    return {
      ok: true,
      data: {
        averageRating: typeof data?.averageRating === "number" ? data.averageRating : 0,
        ratingsCount: typeof data?.ratingsCount === "number" ? data.ratingsCount : 0,
      },
    };
  } catch (error) {
    return readFailure(error);
  }
}

/** The most recent written reviews for one member, newest first. */
export async function listRecentRatingsFor(targetId: string): Promise<JoinResult<MemberRating[]>> {
  try {
    const fs: Firestore = getFirebaseClient().firestore;
    const snap = await getDocs(
      query(
        collection(fs, MEMBER_RATINGS_COLLECTION),
        where("targetId", "==", targetId),
        orderBy("createdAt", "desc"),
        limit(RECENT_RATINGS_LIMIT),
      ),
    );
    const ratings = snap.docs
      .map((item) => {
        const data = item.data();
        return {
          id: item.id,
          raterId: String(data.raterId ?? ""),
          raterName: String(data.raterName ?? "Chalte member"),
          rating: Number(data.rating ?? 0),
          review: typeof data.review === "string" ? data.review : "",
          createdAt: toDate(data.createdAt),
        };
      })
      .filter((rating) => rating.review.length > 0);
    return { ok: true, data: ratings };
  } catch (error) {
    return readFailure(error);
  }
}

/** The caller's own blocks, newest first. */
export async function listBlockedMembers(blockerId: string): Promise<JoinResult<BlockedMember[]>> {
  try {
    const fs: Firestore = getFirebaseClient().firestore;
    const snap = await getDocs(
      query(
        collection(fs, BLOCKS_COLLECTION),
        where("blockerId", "==", blockerId),
        orderBy("createdAt", "desc"),
        limit(BLOCKED_MEMBERS_LIMIT),
      ),
    );
    return {
      ok: true,
      data: snap.docs.map((item) => {
        const data = item.data();
        return {
          id: item.id,
          blockedId: String(data.blockedId ?? ""),
          createdAt: toDate(data.createdAt),
        };
      }),
    };
  } catch (error) {
    return readFailure(error);
  }
}

/** The caller's existing rating for a member on a ride, if any. */
export async function fetchMyRatingFor(
  rideId: string,
  raterId: string,
  targetId: string,
): Promise<JoinResult<{ rating: number; review: string } | null>> {
  try {
    const fs: Firestore = getFirebaseClient().firestore;
    const snap = await getDoc(
      doc(fs, MEMBER_RATINGS_COLLECTION, memberRatingId(rideId, raterId, targetId)),
    );
    if (!snap.exists()) return { ok: true, data: null };
    const data = snap.data();
    return {
      ok: true,
      data: {
        rating: Number(data.rating ?? 0),
        review: typeof data.review === "string" ? data.review : "",
      },
    };
  } catch (error) {
    return readFailure(error);
  }
}

/** The caller's existing review for a ride, if any. */
export async function fetchMyRideReview(
  rideId: string,
  authorId: string,
): Promise<JoinResult<{ rating: number; comment: string } | null>> {
  try {
    const fs: Firestore = getFirebaseClient().firestore;
    const snap = await getDoc(doc(fs, RIDE_REVIEWS_COLLECTION, rideReviewId(rideId, authorId)));
    if (!snap.exists()) return { ok: true, data: null };
    const data = snap.data();
    return {
      ok: true,
      data: {
        rating: Number(data.rating ?? 0),
        comment: typeof data.comment === "string" ? data.comment : "",
      },
    };
  } catch (error) {
    return readFailure(error);
  }
}

/** Reviews left for one ride, newest first. */
export async function listRideReviews(rideId: string): Promise<JoinResult<RideReview[]>> {
  try {
    const fs: Firestore = getFirebaseClient().firestore;
    const snap = await getDocs(
      query(
        collection(fs, RIDE_REVIEWS_COLLECTION),
        where("rideId", "==", rideId),
        orderBy("createdAt", "desc"),
        limit(RIDE_REVIEWS_LIMIT),
      ),
    );
    return {
      ok: true,
      data: snap.docs.map((item) => {
        const data = item.data();
        return {
          id: item.id,
          authorId: String(data.authorId ?? ""),
          authorName: String(data.authorName ?? "Chalte member"),
          rating: Number(data.rating ?? 0),
          comment: typeof data.comment === "string" ? data.comment : "",
          createdAt: toDate(data.createdAt),
        };
      }),
    };
  } catch (error) {
    return readFailure(error);
  }
}
