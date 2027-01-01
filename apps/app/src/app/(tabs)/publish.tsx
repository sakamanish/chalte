import { useFocusEffect, useRouter } from "expo-router";

import { ROUTES } from "@/lib/routes";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthHeading } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { StatusChip } from "@/components/StatusChip";
import { TabIcon } from "@/components/TabIcon";
import { TabScreen } from "@/components/TabScreen";
import { useAuth } from "@/features/auth/AuthProvider";
import { IncomingRequestsPanel } from "@/features/bookings/IncomingRequestsPanel";
import {
  fetchDriverApplication,
  type DriverApplication,
  type DriverStatus,
} from "@/features/driver/driverService";
import { PublishFlow } from "@/features/publish/PublishFlow";
import { localIsoDate } from "@/features/rides/rideCore";
import { colors, radii, spacing, typography } from "@/theme";

const statusGuidance: Record<DriverStatus, string> = {
  approved: "You're a verified member. You can publish a ride now.",
  pending: "An admin is reviewing your verification. You can publish rides once it is approved.",
  rejected:
    "Your verification wasn't approved. Update your details and resubmit to be reviewed again.",
  suspended: "Your hosting access is suspended, so publishing is unavailable right now.",
};

export default function PublishRoute() {
  const router = useRouter();
  const { user, profile } = useAuth();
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
        eyebrow="Ride hosts"
        title="Publish a ride"
        subtitle="Offer your empty seats on an intercity trip and split the cost."
      />

      {!loaded ? (
        <View
          style={styles.loadingCard}
          role="main"
          accessibilityLabel="Checking verification status"
        >
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Checking your verification status…</Text>
        </View>
      ) : needsRetry ? (
        <>
          <NoticeBanner
            tone="error"
            title="Couldn't check your verification status"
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
              title="Couldn't refresh your verification status"
              message={loadError}
              testID="publish-load-error"
            />
          ) : null}

          {!isApproved ? (
            <View style={styles.card} testID="publish-approval-required">
              <View style={styles.badgeRow}>
                <View style={styles.iconBadge}>
                  <TabIcon name="publish" color={colors.primaryText} size={22} />
                </View>
                {application ? (
                  <StatusChip tone={application.status} testID="publish-application-status" />
                ) : null}
              </View>

              <Text style={styles.cardTitle}>Verification required</Text>
              <Text style={styles.cardBody}>
                {application
                  ? statusGuidance[application.status]
                  : "Only verified members can host rides on Chalte. Share your licence and vehicle details once, and an admin will review your application before you can publish."}
              </Text>
              {application ? null : (
                <Text style={styles.cardCaption}>
                  {
                    "You'll need your driving licence and vehicle registration details. Submitting takes about two minutes."
                  }
                </Text>
              )}
            </View>
          ) : null}

          {isApproved && user && application ? (
            <PublishFlow
              uid={user.uid}
              hostName={profile?.name ?? null}
              vehicleSeed={{
                make: application.vehicle.make,
                model: application.vehicle.model,
                registrationNumber: application.vehicle.registrationNumber,
                passengerSeats: application.vehicle.passengerSeats,
              }}
              onViewRide={(ride) =>
                router.push({
                  pathname: ROUTES.search,
                  params: {
                    from: ride.origin.city,
                    to: ride.destination.city,
                    date: localIsoDate(ride.departureAt),
                    seats: "1",
                  },
                })
              }
            />
          ) : null}

          {isApproved && user ? <IncomingRequestsPanel uid={user.uid} /> : null}

          {!isApproved ? (
            <>
              {!application || application.status === "rejected" ? (
                <Button
                  label={
                    application ? "Update and resubmit verification" : "Become a verified member"
                  }
                  onPress={() => router.push(ROUTES.driverApply)}
                  testID="publish-apply-button"
                />
              ) : null}
              {application ? (
                <Button
                  label="View application status"
                  variant={application.status === "rejected" ? "secondary" : "primary"}
                  onPress={() => router.push(ROUTES.driverStatus)}
                  testID="publish-status-button"
                />
              ) : null}
            </>
          ) : null}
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
