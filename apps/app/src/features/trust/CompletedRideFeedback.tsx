import type { RideRecord } from "@chalte/types";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { NoticeBanner } from "@/components/NoticeBanner";
import { fetchJoinRequest, listIncomingRequests } from "@/features/bookings/joinRequestService";
import { colors, radii, spacing, typography } from "@/theme";

import { MemberRatingForm } from "./MemberRatingForm";
import { RideReviewForm } from "./RideReviewForm";
import { formatReviewDate, formatStars } from "./trustCore";
import { listRideReviews, type RideReview } from "./trustService";

type Viewer =
  | { status: "loading" }
  | { status: "host" }
  | { status: "member"; accepted: boolean }
  | { status: "error"; message: string };

type MembersState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; members: { uid: string; name: string }[] };

type ReviewsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; reviews: RideReview[] };

/**
 * Feedback block on a completed ride's details: ride review form, member
 * rating forms for the viewer's co-participants, and the ride's reviews.
 * Forms appear only for participants (the host, or a member whose join
 * request was accepted); everyone signed in can read the reviews.
 */
export function CompletedRideFeedback({ ride, uid }: { ride: RideRecord; uid: string }) {
  const [viewer, setViewer] = useState<Viewer>({ status: "loading" });
  const [members, setMembers] = useState<MembersState>({ status: "idle" });
  const [reviews, setReviews] = useState<ReviewsState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    void (async () => {
      if (ride.driverId === uid) {
        if (active) setViewer({ status: "host" });
        setMembers({ status: "loading" });
        const requests = await listIncomingRequests(uid);
        if (!active) return;
        if (!requests.ok) {
          setMembers({ status: "error", message: requests.message });
          return;
        }
        const accepted = requests.data
          .filter((item) => item.request.rideId === ride.id && item.request.status === "accepted")
          .map((item) => ({ uid: item.request.riderId, name: item.request.riderName }));
        setMembers({ status: "ready", members: accepted });
        return;
      }
      const request = await fetchJoinRequest(ride.id, uid);
      if (!active) return;
      if (!request.ok) {
        setViewer({ status: "error", message: request.message });
        return;
      }
      setViewer({
        status: "member",
        accepted: request.data?.status === "accepted",
      });
    })();
    return () => {
      active = false;
    };
  }, [ride.id, ride.driverId, uid]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await listRideReviews(ride.id);
      if (!active) return;
      setReviews(
        result.ok
          ? { status: "ready", reviews: result.data }
          : { status: "error", message: result.message },
      );
    })();
    return () => {
      active = false;
    };
  }, [ride.id]);

  const isParticipant =
    viewer.status === "host" || (viewer.status === "member" && viewer.accepted);

  return (
    <View style={styles.section} testID="ride-feedback">
      <Text style={styles.sectionTitle}>Reviews for this ride</Text>

      {reviews.status === "loading" ? (
        <View style={styles.row} testID="ride-reviews-loading">
          <ActivityIndicator size="small" color={colors.primaryText} />
          <Text style={typography.caption}>Loading reviews…</Text>
        </View>
      ) : reviews.status === "error" ? (
        <NoticeBanner tone="error" title="Couldn't load ride reviews" message={reviews.message} />
      ) : reviews.reviews.length === 0 ? (
        <Text style={typography.caption} testID="ride-reviews-empty">
          No reviews for this ride yet.
        </Text>
      ) : (
        <View style={styles.list} testID="ride-reviews-list">
          {reviews.reviews.map((review) => (
            <View key={review.id} style={styles.reviewCard} testID={`ride-review-${review.id}`}>
              <Text style={styles.starsText}>
                {formatStars(review.rating)} · {review.authorName}
              </Text>
              {review.comment ? <Text style={styles.reviewText}>{review.comment}</Text> : null}
              {review.createdAt.getTime() > 0 ? (
                <Text style={typography.caption}>{formatReviewDate(review.createdAt)}</Text>
              ) : null}
            </View>
          ))}
        </View>
      )}

      {viewer.status === "loading" ? (
        <View style={styles.row} testID="ride-feedback-viewer-loading">
          <ActivityIndicator size="small" color={colors.primaryText} />
          <Text style={typography.caption}>Checking your participation…</Text>
        </View>
      ) : null}

      {!isParticipant ? (
        <Text style={typography.caption} testID="ride-feedback-participants-only">
          Only the host and members whose request was accepted can rate or review this ride.
        </Text>
      ) : (
        <>
          <RideReviewForm rideId={ride.id} uid={uid} />

          {viewer.status === "host" ? (
            members.status === "loading" ? (
              <View style={styles.row}>
                <ActivityIndicator size="small" color={colors.primaryText} />
                <Text style={typography.caption}>Loading accepted members…</Text>
              </View>
            ) : members.status === "error" ? (
              <NoticeBanner
                tone="error"
                title="Couldn't load accepted members"
                message={members.message}
              />
            ) : members.status === "ready" && members.members.length > 0 ? (
              <View style={styles.list} testID="rate-members-list">
                <Text style={styles.sectionTitle}>Rate the members who joined</Text>
                {members.members.map((member) => (
                  <MemberRatingForm
                    key={member.uid}
                    rideId={ride.id}
                    targetId={member.uid}
                    targetName={member.name}
                    raterId={uid}
                  />
                ))}
              </View>
            ) : (
              <Text style={typography.caption}>No accepted members to rate for this ride.</Text>
            )
          ) : (
            <View style={styles.list} testID="rate-host">
              <Text style={styles.sectionTitle}>Rate the host</Text>
              <MemberRatingForm
                rideId={ride.id}
                targetId={ride.driverId}
                targetName={ride.driverName || "Ride host"}
                raterId={uid}
              />
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  list: {
    gap: spacing.sm,
  },
  reviewCard: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 2,
  },
  starsText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primaryText,
  },
  reviewText: {
    fontSize: 14,
    color: colors.ink,
  },
});
