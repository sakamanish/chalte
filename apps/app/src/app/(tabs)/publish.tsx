import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthHeading } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { StatusChip } from "@/components/StatusChip";
import { TabIcon } from "@/components/TabIcon";
import { TabScreen } from "@/components/TabScreen";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  fetchDriverApplication,
  type DriverApplication,
  type DriverStatus,
} from "@/features/driver/driverService";
import { colors, radii, spacing, typography } from "@/theme";

const statusGuidance: Record<DriverStatus, string> = {
  approved: "You're approved to drive and can publish rides as soon as publishing is available.",
  pending: "An admin is reviewing your application. You can publish rides once it is approved.",
  rejected:
    "Your application wasn't approved. Update your details and resubmit to be reviewed again.",
  suspended: "Your driver access is suspended, so publishing is unavailable right now.",
};

export default function PublishRoute() {
  const router = useRouter();
  const { user } = useAuth();
  const [application, setApplication] = useState<DriverApplication | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadApplication = useCallback(async () => {
    if (!user) {
      return;
    }
    const result = await fetchDriverApplication(user.uid);
    if (result.ok) {
      setApplication(result.data);
      setLoadError(null);
    } else {
      setLoadError(result.message);
    }
    setLoaded(true);
  }, [user]);

  const retry = () => {
    setLoaded(false);
    void loadApplication();
  };

  useFocusEffect(
    useCallback(() => {
      void loadApplication();
    }, [loadApplication]),
  );

  const needsRetry = loadError !== null && application === null;
  const isApproved = application?.status === "approved";

  return (
    <TabScreen testID="publish-screen">
      <AuthHeading
        eyebrow="Drivers"
        title="Publish a ride"
        subtitle="Offer your empty seats on an intercity trip and split the cost."
      />

      {!loaded ? (
        <View style={styles.loadingCard} role="main" accessibilityLabel="Checking driver status">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Checking your driver status…</Text>
        </View>
      ) : needsRetry ? (
        <>
          <NoticeBanner
            tone="error"
            title="Couldn't check your driver status"
            message={loadError ?? undefined}
            testID="publish-load-error"
          />
          <Button
            label="Try again"
            variant="secondary"
            onPress={retry}
            testID="publish-retry-button"
          />
        </>
      ) : (
        <>
          {loadError ? (
            <NoticeBanner
              tone="error"
              title="Couldn't refresh your driver status"
              message={loadError}
              testID="publish-load-error"
            />
          ) : null}

          <View
            style={styles.card}
            testID={isApproved ? "publish-approved" : "publish-approval-required"}
          >
            <View style={styles.badgeRow}>
              <View style={styles.iconBadge}>
                <TabIcon name="publish" color={colors.primaryText} size={22} />
              </View>
              {application ? (
                <StatusChip tone={application.status} testID="publish-application-status" />
              ) : null}
            </View>

            <Text style={styles.cardTitle}>
              {isApproved ? "You're approved to drive" : "Driver approval required"}
            </Text>
            <Text style={styles.cardBody}>
              {application
                ? statusGuidance[application.status]
                : "Only approved drivers can publish rides on Chalte. Share your driving licence and vehicle details, and an admin will review your application before you can publish."}
            </Text>
            {application ? null : (
              <Text style={styles.cardCaption}>
                {
                  "You'll need your driving licence and vehicle registration details. Submitting takes about two minutes."
                }
              </Text>
            )}
          </View>

          {isApproved ? (
            <>
              <NoticeBanner
                tone="info"
                title="Ride publishing is coming soon"
                message="In the next update you'll be able to add your route, departure time, seats and per-seat share of the cost. Nothing is published from this screen yet."
                testID="publish-coming-soon"
              />
              <Button
                label="Back to home"
                variant="secondary"
                onPress={() => router.navigate("/home")}
                testID="publish-go-home-button"
              />
            </>
          ) : (
            <>
              {!application || application.status === "rejected" ? (
                <Button
                  label={application ? "Update and resubmit" : "Become a driver"}
                  onPress={() => router.push("/driver-apply")}
                  testID="publish-apply-button"
                />
              ) : null}
              {application ? (
                <Button
                  label="View application status"
                  variant={application.status === "rejected" ? "secondary" : "primary"}
                  onPress={() => router.push("/driver-status")}
                  testID="publish-status-button"
                />
              ) : null}
            </>
          )}
        </>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  loadingCard: {
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  loadingText: {
    ...typography.caption,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.2,
  },
  cardBody: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
  },
  cardCaption: {
    ...typography.caption,
  },
});
