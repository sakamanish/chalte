import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { TextField } from "@/components/TextField";
import { colors, radii, spacing, typography } from "@/theme";

import { MAX_REVIEW_LENGTH, cleanReviewText, formatStars, isValidStars, starLabel } from "./trustCore";
import { fetchMyRatingFor, submitMemberRating } from "./trustService";
import { StarRatingInput } from "./StarRatingInput";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; existing: { rating: number; review: string } | null };

export function MemberRatingForm({
  rideId,
  targetId,
  targetName,
  raterId,
}: {
  rideId: string;
  targetId: string;
  targetName: string;
  raterId: string;
}) {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoad({ status: "loading" });
      const result = await fetchMyRatingFor(rideId, raterId, targetId);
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
  }, [rideId, raterId, targetId, attempt]);

  if (load.status === "loading") {
    return (
      <View style={styles.row} testID={`member-rating-loading-${targetId}`}>
        <ActivityIndicator size="small" color={colors.primaryText} />
        <Text style={typography.caption}>Loading your rating for {targetName}…</Text>
      </View>
    );
  }

  if (load.status === "error") {
    return (
      <View style={styles.card}>
        <NoticeBanner
          tone="error"
          title="Couldn't load your rating"
          message={load.message}
          testID={`member-rating-error-${targetId}`}
        />
        <Button
          label="Try again"
          variant="secondary"
          onPress={() => setAttempt((value) => value + 1)}
          testID={`member-rating-retry-${targetId}`}
        />
      </View>
    );
  }

  const existing = load.existing;
  if (existing && !submitted) {
    return (
      <View style={styles.card} testID={`member-rating-existing-${targetId}`}>
        <Text style={styles.name}>{targetName}</Text>
        <Text style={styles.starsText}>
          {formatStars(existing.rating)} {starLabel(existing.rating)}
        </Text>
        {existing.review ? <Text style={styles.review}>{existing.review}</Text> : null}
        <Text style={typography.caption}>You already rated this member for this ride.</Text>
      </View>
    );
  }

  if (submitted) {
    return (
      <View style={styles.card} testID={`member-rating-success-${targetId}`}>
        <NoticeBanner
          tone="success"
          title="Rating submitted"
          message={`Thanks for rating ${targetName}.`}
        />
        {existing ? (
          <>
            <Text style={styles.starsText}>
              {formatStars(existing.rating)} {starLabel(existing.rating)}
            </Text>
            {existing.review ? <Text style={styles.review}>{existing.review}</Text> : null}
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
    const result = await submitMemberRating({
      rideId,
      targetId,
      rating: stars,
      review: cleanReviewText(review, MAX_REVIEW_LENGTH),
    });
    setBusy(false);
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    setLoad({
      status: "ready",
      existing: { rating: result.data.rating, review: cleanReviewText(review, MAX_REVIEW_LENGTH) },
    });
    setSubmitted(true);
  };

  return (
    <View style={styles.card} testID={`member-rating-form-${targetId}`}>
      <Text style={styles.name}>Rate {targetName}</Text>
      <StarRatingInput
        value={stars}
        onChange={setStars}
        disabled={busy}
        label="Your rating"
        testIDPrefix={`member-rating-star-${targetId}`}
      />
      <TextField
        label="Short review (optional)"
        value={review}
        onChangeText={setReview}
        placeholder="How was the ride with this member?"
        maxLength={MAX_REVIEW_LENGTH}
        multiline
        editable={!busy}
        testID={`member-rating-review-${targetId}`}
      />
      {submitError ? (
        <NoticeBanner
          tone="error"
          title="Couldn't submit rating"
          message={submitError}
          testID={`member-rating-submit-error-${targetId}`}
        />
      ) : null}
      <Button
        label={stars ? `Submit ${starLabel(stars)} rating` : "Choose a star rating"}
        onPress={() => void handleSubmit()}
        disabled={!canSubmit}
        loading={busy}
        testID={`member-rating-submit-${targetId}`}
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
  name: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  starsText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primaryText,
  },
  review: {
    fontSize: 14,
    color: colors.inkSoft,
  },
});
