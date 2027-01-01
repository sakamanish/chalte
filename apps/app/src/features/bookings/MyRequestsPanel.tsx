import type { RideRecord } from "@chalte/types";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { formatDeparture, formatRupees } from "@/features/rides/rideCore";
import { RideStatusChip } from "@/features/rides/RideStatusChip";
import { ROUTES, rideDetailsRoute } from "@/lib/routes";
import { colors, radii, spacing, typography } from "@/theme";

import {
  JOINED_SECTIONS,
  joinedSectionOf,
  requestStatusExplanation,
  type JoinedSectionKey,
} from "./joinRequestCore";
import {
  cancelJoinRequest,
  listMyRequests,
  type JoinRequestWithRide,
} from "./joinRequestService";
import { RequestStatusChip } from "./RequestStatusChip";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: JoinRequestWithRide[] };

/** Joined Rides: the member's own requests, grouped by the ride's lifecycle. */
export function JoinedRidesPanel({ uid }: { uid: string }) {
  const router = useRouter();
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notices, setNotices] = useState<Record<string, string>>({});

  const loadOnce = useCallback(
    async (isActive: () => boolean) => {
      const result = await listMyRequests(uid);
      if (!isActive()) return;
      if (result.ok) {
        setLoad({
          status: "ready",
          items: [...result.data].sort(
            (a, b) => b.request.createdAt.getTime() - a.request.createdAt.getTime(),
          ),
        });
      } else {
        setLoad({ status: "error", message: result.message });
      }
    },
    [uid],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadOnce(() => active);
      return () => {
        active = false;
      };
    }, [loadOnce]),
  );

  const retry = () => {
    setLoad({ status: "loading" });
    void loadOnce(() => true);
  };

  const cancel = async (item: JoinRequestWithRide) => {
    const key = item.request.id;
    setBusy(key);
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    const result = await cancelJoinRequest(item.request.rideId);
    setBusy(null);
    if (!result.ok) {
      setErrors((current) => ({ ...current, [key]: result.message }));
      return;
    }
    setLoad((current) =>
      current.status === "ready"
        ? {
            status: "ready",
            items: current.items.map((entry) =>
              entry.request.id === key
                ? {
                    ...entry,
                    request: { ...entry.request, status: "cancelled", updatedAt: new Date() },
                  }
                : entry,
            ),
          }
        : current,
    );
    setNotices((current) => ({ ...current, [key]: "Request cancelled." }));
  };

  if (load.status === "loading") {
    return (
      <View style={styles.emptyCard} testID="joined-rides-loading">
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={styles.body}>Loading your rides…</Text>
      </View>
    );
  }

  if (load.status === "error") {
    return (
      <View style={styles.stack} testID="joined-rides-error">
        <NoticeBanner tone="error" title="Couldn't load your rides" message={load.message} />
        <Button
          label="Try again"
          variant="secondary"
          onPress={retry}
          testID="joined-rides-retry"
        />
      </View>
    );
  }

  if (load.items.length === 0) {
    return (
      <View style={styles.emptyCard} testID="joined-rides-empty">
        <Text style={styles.emptyTitle}>No joined rides yet</Text>
        <Text style={styles.body}>
          When you request a seat on a ride, it will show up here with the ride and request status.
        </Text>
        <Button
          label="Find a ride"
          variant="secondary"
          onPress={() => router.navigate(ROUTES.root)}
          testID="joined-rides-find-button"
        />
      </View>
    );
  }

  const bySection = new Map<JoinedSectionKey, JoinRequestWithRide[]>();
  for (const item of load.items) {
    const section = joinedSectionOf(item.request, item.ride);
    const list = bySection.get(section) ?? [];
    list.push(item);
    bySection.set(section, list);
  }

  return (
    <View style={styles.stack} testID="joined-rides-panel">
      {JOINED_SECTIONS.map((section) => {
        const items = bySection.get(section.key);
        if (!items || items.length === 0) return null;
        return (
          <View key={section.key} style={styles.section} testID={`joined-section-${section.key}`}>
            <Text style={styles.sectionTitle}>
              {section.label} ({items.length})
            </Text>
            {items.map((item) => {
              const key = item.request.id;
              const ride: RideRecord | null = item.ride;
              const pending = item.request.status === "pending";
              const rideOpen =
                ride !== null && (ride.status === "published" || ride.status === "in_progress");
              const notice = notices[key];
              const error = errors[key];
              return (
                <View key={key} style={styles.card} testID={`joined-ride-${key}`}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.route} testID={`joined-ride-route-${key}`}>
                      {ride
                        ? `${ride.origin.city} → ${ride.destination.city}`
                        : "Ride no longer available"}
                    </Text>
                    <RequestStatusChip
                      status={item.request.status}
                      testID={`joined-ride-request-status-${key}`}
                    />
                  </View>
                  {ride ? <RideStatusChip status={ride.status} testID={`joined-ride-status-${key}`} /> : null}
                  {ride ? (
                    <Text style={styles.caption}>
                      {formatDeparture(ride.departureAt)} · Host: {ride.driverName}
                    </Text>
                  ) : null}
                  <Text style={styles.summary}>
                    {item.request.seatsRequested}{" "}
                    {item.request.seatsRequested === 1 ? "seat" : "seats"} ·{" "}
                    {formatRupees(item.request.totalContribution)} contribution (
                    {formatRupees(item.request.contributionPerSeat)} per seat)
                  </Text>
                  <Text style={styles.bodyLeft} testID={`joined-ride-message-${key}`}>
                    {ride?.status === "cancelled" && item.request.status !== "cancelled"
                      ? "The host cancelled this ride."
                      : requestStatusExplanation(item.request.status)}
                  </Text>

                  {notice ? (
                    <NoticeBanner tone="success" title={notice} testID={`joined-ride-notice-${key}`} />
                  ) : null}
                  {error ? (
                    <NoticeBanner
                      tone="error"
                      title="Couldn't cancel your request"
                      message={error}
                      testID={`joined-ride-error-${key}`}
                    />
                  ) : null}

                  <View style={styles.actions}>
                    {ride ? (
                      <Button
                        label="View ride"
                        variant="secondary"
                        onPress={() => router.push(rideDetailsRoute(item.request.rideId))}
                        testID={`joined-ride-view-${key}`}
                        style={styles.actionButton}
                      />
                    ) : null}
                    {pending && rideOpen ? (
                      <Button
                        label="Cancel request"
                        variant="secondary"
                        loading={busy === key}
                        disabled={busy !== null}
                        onPress={() => void cancel(item)}
                        testID={`joined-ride-cancel-${key}`}
                        style={styles.actionButton}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}
      <Text style={styles.caption}>Showing your {load.items.length} most recent ride requests.</Text>
    </View>
  );
}

/** Kept as a named alias the Activity screen used before the My Rides rename. */
export const MyRequestsPanel = JoinedRidesPanel;

const styles = StyleSheet.create({
  stack: {
    gap: spacing.md,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  body: {
    ...typography.caption,
    textAlign: "center",
    maxWidth: 360,
  },
  bodyLeft: {
    ...typography.caption,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    flexWrap: "wrap",
  },
  route: {
    flex: 1,
    minWidth: 160,
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  summary: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  caption: {
    ...typography.caption,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  actionButton: {
    flex: 1,
  },
});
