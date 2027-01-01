import type { RideRecord } from "@chalte/types";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthHeading } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { TabScreen } from "@/components/TabScreen";
import { TabIcon } from "@/components/TabIcon";
import { useAuth } from "@/features/auth/AuthProvider";
import { decodePlaceParam } from "@/features/location/selectionCore";
import { RideResultCard } from "@/features/rides/RideResultCard";
import { isValidIsoDate } from "@/features/rides/rideCore";
import { searchRides } from "@/features/rides/rideService";
import { describeTravelDate } from "@/features/search/searchDates";
import { ROUTES, rideDetailsRoute } from "@/lib/routes";
import { colors, radii, spacing, typography } from "@/theme";

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; title: string; message: string }
  | { status: "loaded"; rides: RideRecord[] };

export default function SearchRoute() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    from?: string | string[];
    to?: string | string[];
    date?: string | string[];
    seats?: string | string[];
    origin?: string | string[];
    destination?: string | string[];
  }>();

  const from = firstParam(params.from)?.trim() ?? "";
  const to = firstParam(params.to)?.trim() ?? "";
  const date = firstParam(params.date) ?? "";
  const originParam = firstParam(params.origin);
  const destinationParam = firstParam(params.destination);
  const seatsValue = Number(firstParam(params.seats));
  const seats = Number.isFinite(seatsValue) && seatsValue > 0 ? Math.round(seatsValue) : null;
  const hasSearch = Boolean(from && to && isValidIsoDate(date));
  const [state, setState] = useState<LoadState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!hasSearch) {
        setState({ status: "idle" });
        return;
      }
      setState({ status: "loading" });
      const result = await searchRides({
        from,
        to,
        date,
        seats: seats ?? 1,
        origin: decodePlaceParam(originParam ?? undefined),
        destination: decodePlaceParam(destinationParam ?? undefined),
      });
      if (!active) return;
      if (result.ok) {
        setState({ status: "loaded", rides: result.data });
      } else {
        setState({ status: "error", title: result.title, message: result.message });
      }
    })();
    return () => {
      active = false;
    };
  }, [hasSearch, from, to, date, seats, originParam, destinationParam, attempt]);

  const retry = () => setAttempt((value) => value + 1);

  return (
    <TabScreen testID="search-screen">
      <AuthHeading
        eyebrow="Find a ride"
        title="Search rides"
        subtitle="Compare intercity rides that match your route and travel date."
      />

      {hasSearch ? (
        <View style={styles.summaryCard} testID="search-summary">
          <View style={styles.summaryIcon}>
            <TabIcon name="search" color={colors.primaryText} size={20} />
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryRoute}>
              {from} → {to}
            </Text>
            <Text style={styles.summaryMeta}>
              {describeTravelDate(date)}
              {seats ? ` · ${seats} ${seats === 1 ? "seat" : "seats"}` : ""}
            </Text>
          </View>
        </View>
      ) : null}

      {!hasSearch ? (
        <>
          <NoticeBanner
            tone="info"
            title="Tell us where you're going"
            message="Enter your starting point, destination and travel date on Home, then search to see matching rides."
            testID="search-no-query"
          />
          <Button
            label="Back to home"
            variant="secondary"
            onPress={() => router.navigate(ROUTES.root)}
            testID="search-go-home-button"
          />
        </>
      ) : state.status === "loading" || state.status === "idle" ? (
        <View
          style={styles.loadingCard}
          accessibilityLabel="Loading matching rides"
          testID="search-loading"
        >
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Finding rides for your route…</Text>
        </View>
      ) : state.status === "error" ? (
        <>
          <NoticeBanner
            tone="error"
            title={state.title}
            message={state.message}
            testID="search-error"
          />
          <Button label="Try again" variant="secondary" onPress={retry} testID="search-retry" />
        </>
      ) : state.rides.length === 0 ? (
        <>
          <View style={styles.emptyCard} testID="search-empty">
            <Text style={styles.emptyTitle}>No rides match yet</Text>
            <Text style={styles.emptyBody}>
              No one has published a ride from {from} to {to} on {describeTravelDate(date)} yet.
              We look for rides starting within 30 km of your origin and ending within 20 km of your
              destination. Try another date, or publish a ride yourself if you are travelling this
              route.
            </Text>
          </View>
          <Button
            label="Publish a ride"
            variant="secondary"
            onPress={() => router.push(ROUTES.publish)}
            testID="search-publish-button"
          />
        </>
      ) : (
        <View style={styles.results} testID="search-results">
          <Text style={styles.resultsCount} testID="search-results-count">
            {state.rides.length} {state.rides.length === 1 ? "ride" : "rides"} found
          </Text>
          {state.rides.map((ride) => (
            <RideResultCard
              key={ride.id}
              ride={ride}
              isOwnRide={ride.driverId === user?.uid}
              onPress={() => router.push(rideDetailsRoute(ride.id))}
            />
          ))}
          <Button
            label="Publish a ride"
            variant="secondary"
            onPress={() => router.push(ROUTES.publish)}
            testID="search-publish-button"
          />
        </View>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryCopy: {
    flex: 1,
    gap: 2,
  },
  summaryRoute: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  summaryMeta: {
    ...typography.caption,
  },
  loadingCard: {
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  loadingText: {
    ...typography.caption,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  emptyBody: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
  },
  results: {
    gap: spacing.md,
  },
  resultsCount: {
    ...typography.caption,
    fontWeight: "700",
  },
});
