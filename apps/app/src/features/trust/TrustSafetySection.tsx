import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { colors, radii, spacing, typography } from "@/theme";

import { formatAverageRating, formatStars, formatReviewDate } from "./trustCore";
import {
  fetchRatingSummary,
  getMemberProfile,
  listBlockedMembers,
  listRecentRatingsFor,
  unblockMember,
  type BlockedMember,
  type MemberRating,
} from "./trustService";

type SummaryState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; averageRating: number; ratingsCount: number };

type ReviewsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; reviews: MemberRating[] };

type BlockedState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; members: (BlockedMember & { name: string })[] };

/**
 * Trust & Safety section on the member's own profile: rating summary, recent
 * reviews left for them, and the members they have blocked with unblock.
 */
export function TrustSafetySection({ uid }: { uid: string }) {
  const [summary, setSummary] = useState<SummaryState>({ status: "loading" });
  const [reviews, setReviews] = useState<ReviewsState>({ status: "loading" });
  const [blocked, setBlocked] = useState<BlockedState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      setSummary({ status: "loading" });
      setReviews({ status: "loading" });
      setBlocked({ status: "loading" });
      const [summaryResult, reviewsResult, blockedResult] = await Promise.all([
        fetchRatingSummary(uid),
        listRecentRatingsFor(uid),
        listBlockedMembers(uid),
      ]);
      if (!active) return;
      setSummary(
        summaryResult.ok
          ? {
              status: "ready",
              averageRating: summaryResult.data.averageRating,
              ratingsCount: summaryResult.data.ratingsCount,
            }
          : { status: "error", message: summaryResult.message },
      );
      setReviews(
        reviewsResult.ok
          ? { status: "ready", reviews: reviewsResult.data }
          : { status: "error", message: reviewsResult.message },
      );
      if (!blockedResult.ok) {
        setBlocked({ status: "error", message: blockedResult.message });
        return;
      }
      const withNames = await Promise.all(
        blockedResult.data.map(async (member) => {
          const profile = await getMemberProfile(member.blockedId);
          return {
            ...member,
            name: profile.ok ? profile.data.name : `Member ${member.blockedId.slice(-6)}`,
          };
        }),
      );
      if (!active) return;
      setBlocked({ status: "ready", members: withNames });
    })();
    return () => {
      active = false;
    };
  }, [uid, attempt]);

  const handleUnblock = async (blockedId: string) => {
    setBusyId(blockedId);
    setActionError(null);
    setNotice(null);
    const result = await unblockMember(blockedId);
    setBusyId(null);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    setConfirmId(null);
    setBlocked((current) =>
      current.status === "ready"
        ? { status: "ready", members: current.members.filter((m) => m.blockedId !== blockedId) }
        : current,
    );
    setNotice("Member unblocked. They can request to join your rides again.");
  };

  const hasLoadError =
    summary.status === "error" || reviews.status === "error" || blocked.status === "error";

  return (
    <View style={styles.section} testID="trust-safety-section">
      <Text style={styles.sectionTitle}>Trust & safety</Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Your rating</Text>
        {summary.status === "loading" ? (
          <View style={styles.row}>
            <ActivityIndicator size="small" color={colors.primaryText} />
            <Text style={typography.caption}>Loading your rating…</Text>
          </View>
        ) : summary.status === "error" ? (
          <NoticeBanner tone="error" title="Couldn't load your rating" message={summary.message} />
        ) : (
          <Text style={styles.ratingValue} testID="trust-rating-summary">
            {formatAverageRating(summary)}
          </Text>
        )}
        <Text style={typography.caption}>
          Members you rode with on a completed ride can rate you from 1 to 5 stars.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Recent reviews</Text>
        {reviews.status === "loading" ? (
          <View style={styles.row}>
            <ActivityIndicator size="small" color={colors.primaryText} />
            <Text style={typography.caption}>Loading reviews…</Text>
          </View>
        ) : reviews.status === "error" ? (
          <NoticeBanner tone="error" title="Couldn't load reviews" message={reviews.message} />
        ) : reviews.reviews.length === 0 ? (
          <Text style={typography.caption} testID="trust-reviews-empty">
            No reviews yet.
          </Text>
        ) : (
          <View style={styles.list} testID="trust-reviews-list">
            {reviews.reviews.map((review) => (
              <View key={review.id} style={styles.reviewItem}>
                <Text style={styles.reviewStars}>
                  {formatStars(review.rating)} · {review.raterName}
                </Text>
                <Text style={styles.reviewText}>{review.review}</Text>
                {review.createdAt.getTime() > 0 ? (
                  <Text style={typography.caption}>{formatReviewDate(review.createdAt)}</Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Blocked members</Text>
        {blocked.status === "loading" ? (
          <View style={styles.row}>
            <ActivityIndicator size="small" color={colors.primaryText} />
            <Text style={typography.caption}>Loading blocked members…</Text>
          </View>
        ) : blocked.status === "error" ? (
          <NoticeBanner
            tone="error"
            title="Couldn't load blocked members"
            message={blocked.message}
          />
        ) : blocked.members.length === 0 ? (
          <Text style={typography.caption} testID="trust-blocked-empty">
            You haven&apos;t blocked anyone.
          </Text>
        ) : (
          <View style={styles.list} testID="trust-blocked-list">
            {blocked.members.map((member) => (
              <View key={member.id} style={styles.blockedItem} testID={`blocked-${member.blockedId}`}>
                <Text style={styles.blockedName}>{member.name}</Text>
                {confirmId === member.blockedId ? (
                  <View style={styles.confirmRow}>
                    <Button
                      label={busyId === member.blockedId ? "Unblocking…" : "Confirm unblock"}
                      onPress={() => void handleUnblock(member.blockedId)}
                      loading={busyId === member.blockedId}
                      disabled={busyId !== null}
                      testID={`unblock-confirm-${member.blockedId}`}
                    />
                    <Button
                      label="Cancel"
                      variant="ghost"
                      onPress={() => setConfirmId(null)}
                      disabled={busyId !== null}
                      testID={`unblock-cancel-${member.blockedId}`}
                    />
                  </View>
                ) : (
                  <Button
                    label="Unblock"
                    variant="secondary"
                    onPress={() => {
                      setActionError(null);
                      setNotice(null);
                      setConfirmId(member.blockedId);
                    }}
                    testID={`unblock-${member.blockedId}`}
                  />
                )}
              </View>
            ))}
          </View>
        )}
        <Text style={typography.caption}>
          Blocked members can&apos;t send new join requests to your rides, and neither of you can
          interact with the other. Existing rides and requests are kept.
        </Text>
      </View>

      {actionError ? (
        <NoticeBanner tone="error" title="Couldn't unblock member" message={actionError} />
      ) : null}
      {notice ? (
        <NoticeBanner tone="success" title={notice} testID="trust-unblock-notice" />
      ) : null}
      {hasLoadError ? (
        <Button
          label="Try again"
          variant="secondary"
          onPress={() => setAttempt((value) => value + 1)}
          testID="trust-safety-retry"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  card: {
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  cardLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  ratingValue: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.primaryText,
  },
  list: {
    gap: spacing.sm,
  },
  reviewItem: {
    gap: 2,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  reviewStars: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primaryText,
  },
  reviewText: {
    fontSize: 14,
    color: colors.ink,
  },
  blockedItem: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  blockedName: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  confirmRow: {
    gap: spacing.xs,
  },
});
