import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { TextField } from "@/components/TextField";
import { colors, radii, spacing, typography } from "@/theme";

import { MAX_COMMENT_LENGTH, cleanReviewText, formatStars, isValidStars, starLabel } from "./trustCore";
import { fetchMyRideReview, submitRideReview } from "./trustService";
import { StarRatingInput } from "./StarRatingInput";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; existing: { rating: number; comment: string } | null };

export function RideReviewForm({ rideId, uid }: { rideId: string; uid: string }) {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoad({ status: "loading" });
      const result = await fetchMyRideReview(rideId, uid);
      if (!active) return;
      if (!result.ok) {
        setLoad({ status: "error", message: result.message });
      } else {
        setLoad({ status: "ready", existing: result.data });
      }
    })();
    return () => {
      active = false;
    };
  }, [rideId, uid, attempt]);

  if (load.status === "loading") {
    return (
      <View style={styles.row} testID="ride-review-loading">
        <ActivityIndicator size="small" color={colors.primaryText} />
        <Text style={typography.caption}>Loading your ride review…</Text>
      </View>
    );
  }

  if (load.status === "error") {
    return (
      <View style={styles.card}>
        <NoticeBanner
          tone="error"
          title="Couldn't load your review"
          message={load.message}
          testID="ride-review-error"
        />
        <Button
          label="Try again"
          variant="secondary"
          onPress={() => setAttempt((value) => value + 1)}
          testID="ride-review-retry"
        />
      </View>
    );
  }

  const existing = load.existing;
  if (existing && !submitted) {
    return (
      <View style={styles.card} testID="ride-review-existing">
        <Text style={styles.title}>Your review of this ride</Text>
        <Text style={styles.starsText}>
          {formatStars(existing.rating)} {starLabel(existing.rating)}
        </Text>
        {existing.comment ? <Text style={styles.comment}>{existing.comment}</Text> : null}
        <Text style={typography.caption}>You already reviewed this ride.</Text>
      </View>
    );
  }

  if (submitted) {
    return (
      <View style={styles.card} testID="ride-review-success">
        <NoticeBanner tone="success" title="Review submitted" message="Thanks for reviewing this ride." />
        {existing ? (
          <>
            <Text style={styles.starsText}>
              {formatStars(existing.rating)} {starLabel(existing.rating)}
            </Text>
            {existing.comment ? <Text style={styles.comment}>{existing.comment}</Text> : null}
          </>
        ) : null}
      </View>
    );
  }

  const canSubmit = isValidStars(stars) && !busy;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setSubmitError(null);
    const cleaned = cleanReviewText(comment, MAX_COMMENT_LENGTH);
    const result = await submitRideReview({ rideId, rating: stars, comment: cleaned });
    setBusy(false);
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    setLoad({ status: "ready", existing: { rating: result.data.rating, comment: cleaned } });
    setSubmitted(true);
  };

  return (
    <View style={styles.card} testID="ride-review-form">
      <Text style={styles.title}>Review this ride</Text>
      <StarRatingInput
        value={stars}
        onChange={setStars}
        disabled={busy}
        label="Your ride rating"
        testIDPrefix="ride-review-star"
      />
      <TextField
        label="Comment (optional)"
        value={comment}
        onChangeText={setComment}
        placeholder="Share how the ride went for future riders."
        maxLength={MAX_COMMENT_LENGTH}
        multiline
        editable={!busy}
        testID="ride-review-comment"
      />
      {submitError ? (
        <NoticeBanner
          tone="error"
          title="Couldn't submit review"
          message={submitError}
          testID="ride-review-submit-error"
        />
      ) : null}
      <Button
        label={stars ? `Submit ${starLabel(stars)} review` : "Choose a star rating"}
        onPress={() => void handleSubmit()}
        disabled={!canSubmit}
        loading={busy}
        testID="ride-review-submit"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  starsText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primaryText,
  },
  comment: {
    fontSize: 14,
    color: colors.inkSoft,
  },
});
