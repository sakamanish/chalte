import type { RideRecord } from "@chalte/types";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import {
  filterRidesByStatus,
  hostActionsFor,
  occupiedSeats,
  RIDE_STATUS_LABELS,
  RIDE_STATUS_ORDER,
  type RideLifecycleAction,
  type RideStatusFilter,
} from "@/features/rides/rideLifecycle";
import { updateRideStatus, listHostRides } from "@/features/rides/rideManagementService";
import { formatDeparture, formatRupees } from "@/features/rides/rideCore";
import { RideStatusChip } from "@/features/rides/RideStatusChip";
import { rideDetailsRoute } from "@/lib/routes";
import { colors, radii, spacing, typography } from "@/theme";

import {
  listIncomingRequests,
  respondToJoinRequest,
  type JoinRequestWithRide,
} from "./joinRequestService";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; rides: RideRecord[]; requests: JoinRequestWithRide[] };

const FILTERS: { value: RideStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  ...RIDE_STATUS_ORDER.map((status) => ({ value: status as RideStatusFilter, label: RIDE_STATUS_LABELS[status] })),
];

/** Host view: rides published by the signed-in member, with their requests and lifecycle actions. */
export function HostRidesPanel({ uid }: { uid: string }) {
  const router = useRouter();
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [filter, setFilter] = useState<RideStatusFilter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notices, setNotices] = useState<Record<string, string>>({});
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);

  const loadOnce = useCallback(
    async (isActive: () => boolean) => {
      const [ridesResult, requestsResult] = await Promise.all([
        listHostRides(uid),
        listIncomingRequests(uid),
      ]);
      if (!isActive()) return;
      if (!ridesResult.ok) {
        setLoad({ status: "error", message: ridesResult.message });
        return;
      }
      setLoad({
        status: "ready",
        rides: [...ridesResult.data].sort(
          (a, b) => b.departureAt.getTime() - a.departureAt.getTime(),
        ),
        requests: requestsResult.ok ? requestsResult.data : [],
      });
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

  const setError = (key: string, message: string | null) =>
    setErrors((current) => {
      const next = { ...current };
      if (message === null) delete next[key];
      else next[key] = message;
      return next;
    });

  const act = async (ride: RideRecord, action: RideLifecycleAction) => {
    const key = `${ride.id}:${action}`;
    setBusy(key);
    setError(ride.id, null);
    const result = await updateRideStatus(ride.id, action);
    setBusy(null);
    setConfirmCancel(null);
    if (!result.ok) {
      setError(ride.id, result.message);
      return;
    }
    const cancelled = new Set(result.data.cancelledRequestIds);
    setLoad((current) =>
      current.status === "ready"
        ? {
            status: "ready",
            rides: current.rides.map((entry) =>
              entry.id === ride.id ? { ...entry, status: result.data.status } : entry,
            ),
            requests: current.requests.map((entry) =>
              entry.request.rideId === ride.id && cancelled.has(entry.request.id)
                ? {
                    ...entry,
                    request: { ...entry.request, status: "cancelled", updatedAt: new Date() },
                  }
                : entry,
            ),
          }
        : current,
    );
    setNotices((current) => ({
      ...current,
      [ride.id]:
        action === "cancel"
          ? `Ride cancelled. ${result.data.cancelledRequestIds.length} pending request${result.data.cancelledRequestIds.length === 1 ? "" : "s"} cancelled; members will see the ride as cancelled.`
          : action === "start"
            ? "Ride started. New join requests are now closed."
            : "Ride marked as completed.",
    }));
  };

  const respond = async (item: JoinRequestWithRide, action: "accept" | "reject") => {
    const key = item.request.id;
    setBusy(`${key}:${action}`);
    setError(key, null);
    const result = await respondToJoinRequest(item.request.rideId, item.request.riderId, action);
    setBusy(null);
    if (!result.ok) {
      setError(key, result.message);
      return;
    }
    setLoad((current) =>
      current.status === "ready"
        ? {
            status: "ready",
            rides: current.rides,
            requests: current.requests.map((entry) =>
              entry.request.id === key
                ? {
                    ...entry,
                    request: {
                      ...entry.request,
                      status: result.data.status,
                      updatedAt: new Date(),
                      respondedAt: new Date(),
                    },
                  }
                : entry,
            ),
          }
        : current,
    );
  };

  if (load.status === "loading") {
    return (
      <View style={styles.stateCard} testID="host-rides-loading">
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={styles.caption}>Loading your published rides…</Text>
      </View>
    );
  }

  if (load.status === "error") {
    return (
      <View style={styles.stack} testID="host-rides-error">
        <NoticeBanner tone="error" title="Couldn't load your rides" message={load.message} />
        <Button label="Try again" variant="secondary" onPress={retry} testID="host-rides-retry" />
      </View>
    );
  }

  if (load.rides.length === 0) {
    return (
      <View style={styles.stateCard} testID="host-rides-empty">
        <Text style={styles.emptyTitle}>No published rides yet</Text>
        <Text style={styles.caption}>
          Publish a ride from the Publish tab. Once members request to join, you can accept or
          reject them and manage the ride here.
        </Text>
      </View>
    );
  }

  const wrapped = load.rides.map((ride) => ({ ride }));
  const filtered = filterRidesByStatus(wrapped, filter);

  return (
    <View style={styles.stack} testID="host-rides-panel">
      <View style={styles.filters} accessibilityRole="tablist">
        {FILTERS.map((entry) => {
          const selected = filter === entry.value;
          return (
            <Pressable
              key={entry.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setFilter(entry.value)}
              style={[styles.filterChip, selected && styles.filterChipSelected]}
              testID={`host-rides-filter-${entry.value}`}
            >
              <Text style={[styles.filterText, selected && styles.filterTextSelected]}>
                {entry.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <View style={styles.stateCard} testID="host-rides-filter-empty">
          <Text style={styles.caption}>No rides in {RIDE_STATUS_LABELS[filter as Exclude<RideStatusFilter, "all">]}.</Text>
        </View>
      ) : (
        RIDE_STATUS_ORDER.map((status) => {
          const sectionRides = filtered.filter((entry) => entry.ride.status === status);
          if (sectionRides.length === 0) return null;
          return (
            <View key={status} style={styles.section} testID={`host-rides-section-${status}`}>
              <Text style={styles.sectionTitle}>
                {RIDE_STATUS_LABELS[status]} ({sectionRides.length})
              </Text>
              {sectionRides.map(({ ride }) => {
                const requests = load.requests.filter((entry) => entry.request.rideId === ride.id);
                const pending = requests
                  .filter((entry) => entry.request.status === "pending")
                  .sort(
                    (a, b) => b.request.createdAt.getTime() - a.request.createdAt.getTime(),
                  );
                const accepted = requests
                  .filter((entry) => entry.request.status === "accepted")
                  .sort(
                    (a, b) =>
                      (a.request.respondedAt?.getTime() ?? a.request.updatedAt.getTime()) -
                      (b.request.respondedAt?.getTime() ?? b.request.updatedAt.getTime()),
                  );
                const actions = hostActionsFor(ride, uid);
                const seatsOccupied = occupiedSeats(ride);
                const rideError = errors[ride.id];
                const rideNotice = notices[ride.id];
                const confirming = confirmCancel === ride.id;
                return (
                  <View key={ride.id} style={styles.card} testID={`host-ride-${ride.id}`}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.route} testID={`host-ride-route-${ride.id}`}>
                        {ride.origin.city} → {ride.destination.city}
                      </Text>
                      <RideStatusChip status={ride.status} testID={`host-ride-status-${ride.id}`} />
                    </View>
                    <Text style={styles.caption}>
                      {formatDeparture(ride.departureAt)} · {formatRupees(ride.expensePerSeat)} per
                      seat
                    </Text>
                    <Text style={styles.seats} testID={`host-ride-seats-${ride.id}`}>
                      Seats: {seatsOccupied} accepted of {ride.seatsTotal} ·{" "}
                      {ride.seatsAvailable} still available
                    </Text>

                    {rideNotice ? (
                      <NoticeBanner
                        tone="success"
                        title={rideNotice}
                        testID={`host-ride-notice-${ride.id}`}
                      />
                    ) : null}
                    {rideError ? (
                      <NoticeBanner
                        tone="error"
                        title="Couldn't update this ride"
                        message={rideError}
                        testID={`host-ride-error-${ride.id}`}
                      />
                    ) : null}

                    <View style={styles.actions}>
                      <Button
                        label="View ride"
                        variant="secondary"
                        onPress={() => router.push(rideDetailsRoute(ride.id))}
                        testID={`host-ride-view-${ride.id}`}
                        style={styles.actionButton}
                      />
                      {actions
                        .filter((entry) => entry.action !== "cancel")
                        .map((entry) => (
                          <Button
                            key={entry.action}
                            label={entry.label}
                            loading={busy === `${ride.id}:${entry.action}`}
                            disabled={busy !== null}
                            onPress={() => void act(ride, entry.action)}
                            testID={`host-ride-${entry.action}-${ride.id}`}
                            style={styles.actionButton}
                          />
                        ))}
                    </View>

                    {actions.some((entry) => entry.action === "cancel") ? (
                      confirming ? (
                        <View style={styles.confirmBox} testID={`host-ride-confirm-${ride.id}`}>
                          <Text style={styles.confirmTitle}>Cancel this ride?</Text>
                          <Text style={styles.caption}>
                            Pending requests will be cancelled and members will see the ride as
                            cancelled. Accepted members keep a record of their accepted request.
                            This cannot be undone.
                          </Text>
                          <View style={styles.actions}>
                            <Button
                              label="Keep ride"
                              variant="secondary"
                              disabled={busy !== null}
                              onPress={() => setConfirmCancel(null)}
                              testID={`host-ride-keep-${ride.id}`}
                              style={styles.actionButton}
                            />
                            <Button
                              label="Confirm cancellation"
                              variant="secondary"
                              loading={busy === `${ride.id}:cancel`}
                              disabled={busy !== null}
                              onPress={() => void act(ride, "cancel")}
                              testID={`host-ride-confirm-cancel-${ride.id}`}
                              style={styles.actionButton}
                            />
                          </View>
                        </View>
                      ) : (
                        <Button
                          label="Cancel ride"
                          variant="secondary"
                          disabled={busy !== null}
                          onPress={() => setConfirmCancel(ride.id)}
                          testID={`host-ride-cancel-${ride.id}`}
                        />
                      )
                    ) : null}

                    <View style={styles.members}>
                      <Text style={styles.membersTitle}>
                        Accepted members ({accepted.length})
                      </Text>
                      {accepted.length === 0 ? (
                        <Text style={styles.caption}>No accepted members yet.</Text>
                      ) : (
                        accepted.map((item) => (
                          <View
                            key={item.request.id}
                            style={styles.memberRow}
                            testID={`host-accepted-${item.request.id}`}
                          >
                            <View style={styles.memberCopy}>
                              <Text style={styles.memberName}>{item.request.riderName}</Text>
                              {item.request.riderVerified ? <VerifiedBadge /> : null}
                            </View>
                            <Text style={styles.caption}>
                              {item.request.seatsRequested}{" "}
                              {item.request.seatsRequested === 1 ? "seat" : "seats"} ·{" "}
                              {formatRupees(item.request.totalContribution)}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>

                    <View style={styles.members}>
                      <Text style={styles.membersTitle}>Pending requests ({pending.length})</Text>
                      {pending.length === 0 ? (
                        <Text style={styles.caption}>No pending requests for this ride.</Text>
                      ) : (
                        pending.map((item) => {
                          const key = item.request.id;
                          const requestError = errors[key];
                          return (
                            <View key={key} style={styles.requestRow} testID={`host-request-${key}`}>
                              <View style={styles.memberCopy}>
                                <Text style={styles.memberName}>{item.request.riderName}</Text>
                                {item.request.riderVerified ? (
                                  <VerifiedBadge testID={`host-request-verified-${key}`} />
                                ) : (
                                  <Text style={styles.caption}>Verification not recorded</Text>
                                )}
                              </View>
                              <Text style={styles.caption}>
                                {item.request.seatsRequested}{" "}
                                {item.request.seatsRequested === 1 ? "seat" : "seats"} ·{" "}
                                {formatRupees(item.request.totalContribution)} · requested{" "}
                                {formatDeparture(item.request.createdAt)}
                              </Text>
                              {requestError ? (
                                <NoticeBanner
                                  tone="error"
                                  title="Couldn't update this request"
                                  message={requestError}
                                  testID={`host-request-error-${key}`}
                                />
                              ) : null}
                              <View style={styles.actions}>
                                <Button
                                  label="Accept"
                                  loading={busy === `${key}:accept`}
                                  disabled={busy !== null}
                                  onPress={() => void respond(item, "accept")}
                                  testID={`host-request-accept-${key}`}
                                  style={styles.actionButton}
                                />
                                <Button
                                  label="Reject"
                                  variant="secondary"
                                  loading={busy === `${key}:reject`}
                                  disabled={busy !== null}
                                  onPress={() => void respond(item, "reject")}
                                  testID={`host-request-reject-${key}`}
                                  style={styles.actionButton}
                                />
                              </View>
                            </View>
                          );
                        })
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.md,
  },
  stateCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.sm,
    alignItems: "flex-start",
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
  },
  filters: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  filterChip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  filterChipSelected: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  filterText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  filterTextSelected: {
    color: colors.surface,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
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
  seats: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  caption: {
    ...typography.caption,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  actionButton: {
    flexGrow: 1,
  },
  confirmBox: {
    backgroundColor: colors.errorSoft,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  confirmTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.error,
  },
  members: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  membersTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.ink,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    flexWrap: "wrap",
  },
  requestRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  memberCopy: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  memberName: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
});
