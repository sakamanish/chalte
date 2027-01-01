import type { MemberProfileView } from "@chalte/types";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useAuth } from "@/features/auth/AuthProvider";
import { ReportMemberForm } from "@/features/trust/ReportMemberForm";
import { formatAverageRating, formatReviewDate, formatStars } from "@/features/trust/trustCore";
import { blockMember, getMemberProfile, unblockMember } from "@/features/trust/trustService";
import { ROUTES } from "@/lib/routes";
import { colors, radii, spacing, typography } from "@/theme";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; member: MemberProfileView };

export default function MemberProfileRoute() {
  const router = useRouter();
  const { status, user, profile, profileLoading } = useAuth();
  const params = useLocalSearchParams<{ id?: string | string[]; rideId?: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const memberId = (rawId ?? "").trim();
  const rawRideId = Array.isArray(params.rideId) ? params.rideId[0] : params.rideId;
  const rideId = (rawRideId ?? "").trim() || undefined;
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [busy, setBusy] = useState<"block" | "unblock" | null>(null);
  const [confirmUnblock, setConfirmUnblock] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    void (async () => {
      setState({ status: "loading" });
      const result = await getMemberProfile(memberId);
      if (!active) return;
      if (!result.ok) {
        setState({ status: "error", message: result.message });
        return;
      }
      setBlockedByMe(result.data.blockedByMe);
      setState({ status: "ready", member: result.data });
    })();
    return () => {
      active = false;
    };
  }, [memberId, status, attempt]);

  if (status === "loading" || (status === "authenticated" && profileLoading && !profile)) {
    return (
      <View style={styles.gateLoading} role="main">
        <ActivityIndicator color={colors.primaryText} accessibilityLabel="Loading" />
      </View>
    );
  }

  if (status !== "authenticated") {
    return <Redirect href={ROUTES.welcome} />;
  }

  if (!profile) {
    return <Redirect href={ROUTES.register} />;
  }

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(ROUTES.root);
    }
  };

  const isSelf = user?.uid === memberId;

  const handleBlock = async () => {
    setBusy("block");
    setActionError(null);
    setNotice(null);
    const result = await blockMember(memberId);
    setBusy(null);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    setBlockedByMe(true);
    setNotice("Member blocked. They can't send new join requests to your rides.");
  };

  const handleUnblock = async () => {
    setBusy("unblock");
    setActionError(null);
    setNotice(null);
    const result = await unblockMember(memberId);
    setBusy(null);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    setBlockedByMe(false);
    setConfirmUnblock(false);
    setNotice("Member unblocked.");
  };

  return (
    <AuthScaffold onBack={goBack} backLabel="Back" testID="member-profile-screen">
      <AuthHeading
        eyebrow="Member profile"
        title="Member"
        subtitle="Rating, reviews and safety options for this member."
      />

      {state.status === "loading" ? (
        <View style={styles.loadingCard} testID="member-profile-loading">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={typography.caption}>Loading member profile…</Text>
        </View>
      ) : state.status === "error" ? (
        <>
          <NoticeBanner
            tone="error"
            title="Couldn't load this profile"
            message={state.message}
            testID="member-profile-error"
          />
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => setAttempt((value) => value + 1)}
            testID="member-profile-retry"
          />
        </>
      ) : (
        <>
          <View style={styles.identityRow}>
            {state.member.photoURL ? (
              <Image
                source={{ uri: state.member.photoURL }}
                style={styles.avatar}
                accessibilityLabel={`${state.member.name} profile photo`}
              />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>
                  {state.member.name.trim().charAt(0).toUpperCase() || "?"}
                </Text>
              </View>
            )}
            <View style={styles.identityCopy}>
              <Text style={styles.name} testID="member-profile-name">
                {state.member.name}
              </Text>
              {state.member.verified ? <VerifiedBadge testID="member-profile-verified" /> : null}
              <Text style={styles.ratingText} testID="member-profile-rating">
                {formatAverageRating({
                  averageRating: state.member.averageRating,
                  ratingsCount: state.member.ratingsCount,
                })}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Recent reviews</Text>
            {state.member.recentReviews.length === 0 ? (
              <Text style={typography.caption} testID="member-profile-reviews-empty">
                No written reviews yet.
              </Text>
            ) : (
              <View style={styles.list} testID="member-profile-reviews">
                {state.member.recentReviews.map((review) => (
                  <View key={review.id} style={styles.reviewItem}>
                    <Text style={styles.reviewStars}>
                      {formatStars(review.rating)} · {review.raterName}
                    </Text>
                    <Text style={styles.reviewText}>{review.review}</Text>
                    <Text style={typography.caption}>{formatReviewDate(review.createdAt)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {isSelf ? (
            <Text style={typography.caption} testID="member-profile-self">
              This is you. Manage blocked members from your profile&apos;s Trust &amp; safety
              section.
            </Text>
          ) : (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Safety</Text>
              {actionError ? (
                <NoticeBanner
                  tone="error"
                  title="Couldn't update block"
                  message={actionError}
                  testID="member-profile-block-error"
                />
              ) : null}
              {notice ? (
                <NoticeBanner tone="success" title={notice} testID="member-profile-block-notice" />
              ) : null}
              {blockedByMe ? (
                confirmUnblock ? (
                  <View style={styles.actionGroup}>
                    <Text style={typography.caption}>
                      Unblock {state.member.name}? They can request to join your rides again.
                    </Text>
                    <Button
                      label={busy === "unblock" ? "Unblocking…" : "Confirm unblock"}
                      onPress={() => void handleUnblock()}
                      loading={busy === "unblock"}
                      disabled={busy !== null}
                      testID="member-profile-unblock-confirm"
                    />
                    <Button
                      label="Cancel"
                      variant="ghost"
                      onPress={() => setConfirmUnblock(false)}
                      disabled={busy !== null}
                      testID="member-profile-unblock-cancel"
                    />
                  </View>
                ) : (
                  <>
                    <Text style={typography.caption}>
                      You have blocked this member. They can&apos;t send new join requests to your
                      rides, and interactions are blocked in both directions.
                    </Text>
                    <Button
                      label="Unblock member"
                      variant="secondary"
                      onPress={() => {
                        setActionError(null);
                        setNotice(null);
                        setConfirmUnblock(true);
                      }}
                      disabled={busy !== null}
                      testID="member-profile-unblock"
                    />
                  </>
                )
              ) : (
                <>
                  <Text style={typography.caption}>
                    Blocking stops new join requests between you both. Existing rides and requests
                    are kept.
                  </Text>
                  <Button
                    label={busy === "block" ? "Blocking…" : "Block member"}
                    variant="secondary"
                    onPress={() => void handleBlock()}
                    loading={busy === "block"}
                    disabled={busy !== null}
                    testID="member-profile-block"
                  />
                </>
              )}
              <ReportMemberForm
                reportedId={memberId}
                reportedName={state.member.name}
                rideId={rideId}
              />
            </View>
          )}
        </>
      )}
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  gateLoading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  loadingCard: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.onPrimary,
  },
  identityCopy: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.ink,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primaryText,
  },
  card: {
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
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
  actionGroup: {
    gap: spacing.sm,
  },
});
