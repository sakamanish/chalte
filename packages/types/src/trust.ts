export type ReportCategory =
  | "inappropriate_behaviour"
  | "harassment"
  | "safety_concern"
  | "misleading_profile"
  | "no_show"
  | "other";

export type ReportStatus = "open" | "under_review" | "resolved" | "dismissed";

/** One member's 1–5 star rating of another member after a completed ride. */
export interface MemberRatingRecord {
  id: string;
  rideId: string;
  raterId: string;
  /** Reviewer name snapshot from their profile. */
  raterName: string;
  targetId: string;
  rating: number;
  review?: string;
  createdAt: Date;
}

/** Public rating summary for one member, kept in `ratingSummaries/{uid}`. */
export interface MemberRatingSummary {
  averageRating: number;
  ratingsCount: number;
}

/** Feedback about a completed ride itself; separate from member ratings. */
export interface RideReviewRecord {
  id: string;
  rideId: string;
  authorId: string;
  authorName: string;
  rating: number;
  comment?: string;
  createdAt: Date;
}

/** A private report about a member, visible to admins and the reporter only. */
export interface ReportRecord {
  id: string;
  reporterId: string;
  reportedId: string;
  rideId: string | null;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** A member blocking another member; one document per (blocker, blocked). */
export interface BlockRecord {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: Date;
}

/** Shape returned by the getMemberProfile callable for the member profile screen. */
export interface MemberProfileView {
  uid: string;
  name: string;
  photoURL: string | null;
  verified: boolean;
  averageRating: number;
  ratingsCount: number;
  recentReviews: {
    id: string;
    rating: number;
    review: string;
    raterName: string;
    createdAt: string;
  }[];
  blockedByMe: boolean;
}
