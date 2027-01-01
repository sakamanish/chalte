import type { MemberRatingSummary, ReportCategory } from "@chalte/types";

export const MAX_REVIEW_LENGTH = 300;
export const MAX_COMMENT_LENGTH = 500;
export const MAX_REPORT_DESCRIPTION_LENGTH = 500;

export const REPORT_CATEGORY_OPTIONS: { value: ReportCategory; label: string }[] = [
  { value: "inappropriate_behaviour", label: "Inappropriate behaviour" },
  { value: "harassment", label: "Harassment" },
  { value: "safety_concern", label: "Safety concern" },
  { value: "misleading_profile", label: "Misleading profile" },
  { value: "no_show", label: "No-show" },
  { value: "other", label: "Other" },
];

export function reportCategoryLabel(category: ReportCategory): string {
  const match = REPORT_CATEGORY_OPTIONS.find((option) => option.value === category);
  return match ? match.label : "Other";
}

export function isValidStars(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

export function starLabel(value: number): string {
  return value === 1 ? "1 star" : `${value} stars`;
}

/** Human summary for a rating average and count; supports the no-ratings state. */
export function formatAverageRating(summary: MemberRatingSummary): string {
  if (!summary.ratingsCount || summary.ratingsCount <= 0) return "No ratings yet";
  const average = summary.averageRating.toFixed(1);
  const count = summary.ratingsCount === 1 ? "1 rating" : `${summary.ratingsCount} ratings`;
  return `${average} ★ (${count})`;
}

export function formatStars(rating: number): string {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return "★".repeat(filled) + "☆".repeat(5 - filled);
}

export function memberRatingId(rideId: string, raterId: string, targetId: string): string {
  return `${rideId}__${raterId}__${targetId}`;
}

export function rideReviewId(rideId: string, authorId: string): string {
  return `${rideId}__${authorId}`;
}

export function cleanReviewText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function formatReviewDate(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
