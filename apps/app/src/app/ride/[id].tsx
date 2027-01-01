import type { RideRecord } from "@chalte/types";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useAuth } from "@/features/auth/AuthProvider";
import { RequestToJoinPanel } from "@/features/bookings/RequestToJoinPanel";
import { formatDeparture, formatRupees } from "@/features/rides/rideCore";
import { getRide } from "@/features/rides/rideService";
import { CompletedRideFeedback } from "@/features/trust/CompletedRideFeedback";
import { ROUTES, memberProfileRoute } from "@/lib/routes";
import { colors, radii, spacing, typography } from "@/theme";

type LoadState =
  | { status: "loading" }
  | { status: "error"; title: string; message: string }
  | { status: "not-found" }
  | { status: "loaded"; ride: RideRecord };

function unavailableReason(ride: RideRecord): string | null {
  if (ride.status === "cancelled") return "This ride was cancelled by the host.";
  if (ride.status === "completed") return "This ride has already been completed.";
  if (ride.status === "in_progress") return "This ride has already started.";
  if (ride.seatsAvailable <= 0) return "This ride has no seats left.";
  if (ride.departureAt.getTime() <= Date.now()) return "This ride has already departed.";
  return null;
}

export default function RideDetailsRoute() {
  const router = useRouter();
  const { status, user, profile, profileLoading } = useAuth();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const rideId = (rawId ?? "").trim();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      setState({ status: "loading" });
      const result = await getRide(rideId);
      if (!active) return;
      if (!result.ok) {
        setState({ status: "error", title: result.title, message: result.message });
      } else if (!result.data) {
        setState({ status: "not-found" });
      } else {
        setState({ status: "loaded", ride: result.data });
      }
    })();
    return () => {
      active = false;
    };
  }, [rideId, attempt]);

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

  return (
    <AuthScaffold onBack={goBack} backLabel="Back" testID="ride-details-screen">
      <AuthHeading
        eyebrow="Ride details"
        title="Your ride"
        subtitle="Route, timing, host and seats for this published ride."
      />

      {state.status === "loading" ? (
        <View
          style={styles.loadingCard}
          accessibilityLabel="Loading ride details"
          testID="ride-details-loading"
        >
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading ride details…</Text>
        </View>
      ) : state.status === "error" ? (
        <>
          <NoticeBanner
            tone="error"
            title={state.title}
            message={state.message}
            testID="ride-details-error"
          />
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => setAttempt((value) => value + 1)}
            testID="ride-details-retry"
          />
        </>
      ) : state.status === "not-found" ? (
        <>
          <NoticeBanner
            tone="warning"
            title="Ride not found"
            message="This ride may have been removed, or the link is out of date."
            testID="ride-details-not-found"
          />
          <Button
            label="Back to search"
            variant="secondary"
            onPress={() => router.replace(ROUTES.search)}
            testID="ride-details-back-search"
          />
        </>
      ) : (
        <RideDetails ride={state.ride} uid={user?.uid ?? ""} />
      )}
    </AuthScaffold>
  );
}

function RideDetails({ ride, uid }: { ride: RideRecord; uid: string }) {
  const router = useRouter();
  const reason = unavailableReason(ride);
  const hostLabel = ride.driverName ? `Hosted by ${ride.driverName}` : "Chalte ride host";
  return (
    <>
      {reason ? (
        <NoticeBanner
          tone="warning"
          title="This ride is not available"
          message={reason}
          testID="ride-details-unavailable"
        />
      ) : null}

      <View style={styles.card} testID="ride-details-card">
        <View style={styles.routeBlock} testID="ride-details-route">
          <Text style={styles.routeCity}>{ride.origin.city}</Text>
          <Text style={styles.routePlace}>{ride.origin.name}</Text>
          {ride.origin.address ? (
            <Text style={styles.routeAddress} testID="ride-details-origin-address">
              {ride.origin.address}
            </Text>
          ) : null}
          <Text style={styles.routeArrow}>↓</Text>
          <Text style={styles.routeCity}>{ride.destination.city}</Text>
          <Text style={styles.routePlace}>{ride.destination.name}</Text>
          {ride.destination.address ? (
            <Text style={styles.routeAddress} testID="ride-details-destination-address">
              {ride.destination.address}
            </Text>
          ) : null}
        </View>

        <View style={styles.divider} />

        <DetailRow label="Departure" testID="ride-details-departure">
          {ride.departureAt.getTime() > 0
            ? formatDeparture(ride.departureAt)
            : "Departure time not recorded"}
        </DetailRow>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Host</Text>
          <View style={styles.hostBlock}>
            <Text style={styles.detailValue} testID="ride-details-host">
              {hostLabel}
            </Text>
            {ride.driverVerified ? (
              <VerifiedBadge testID="ride-details-verified" />
            ) : (
              <Text style={styles.unverified} testID="ride-details-verification">
                Host verification not recorded
              </Text>
            )}
          </View>
        </View>

        <DetailRow label="Vehicle" testID="ride-details-vehicle">
          {ride.vehicleSummary || "Not specified"}
        </DetailRow>

        <DetailRow label="Seats available" testID="ride-details-seats">
          {ride.seatsAvailable} of {ride.seatsTotal} {ride.seatsTotal === 1 ? "seat" : "seats"} left
        </DetailRow>

        <DetailRow label="Contribution" testID="ride-details-contribution">
          {formatRupees(ride.expensePerSeat)} per seat
        </DetailRow>

        {ride.notes ? (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Host notes</Text>
            <Text style={styles.detailValue} testID="ride-details-notes">
              {ride.notes}
            </Text>
          </View>
        ) : null}

        {uid && ride.driverId ? (
          <Button
            label="View host profile"
            variant="secondary"
            onPress={() => router.push(memberProfileRoute(ride.driverId, ride.id))}
            testID="ride-details-host-profile"
          />
        ) : null}
      </View>

      {uid ? <RequestToJoinPanel ride={ride} uid={uid} /> : null}

      {uid && ride.status === "completed" ? (
        <CompletedRideFeedback ride={ride} uid={uid} />
      ) : null}
    </>
  );
}

function DetailRow({
  label,
  children,
  testID,
}: {
  label: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} testID={testID}>
        {children}
      </Text>
    </View>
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
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  loadingText: {
    ...typography.caption,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  routeBlock: {
    gap: 2,
  },
  routeCity: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.ink,
  },
  routePlace: {
    fontSize: 14,
    color: colors.inkSoft,
  },
  routeAddress: {
    fontSize: 13,
    color: colors.inkSoft,
  },
  routeArrow: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.primaryText,
    marginVertical: 2,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  detailRow: {
    gap: 2,
  },
  detailLabel: {
    ...typography.eyebrow,
    letterSpacing: 1,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.ink,
  },
  hostBlock: {
    gap: spacing.xs,
  },
  unverified: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
});
