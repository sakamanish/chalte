import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { formatDeparture, formatRupees } from "@/features/rides/rideCore";
import { colors, radii, spacing, typography } from "@/theme";

import { requestStatusExplanation } from "./joinRequestCore";
import {
  listIncomingRequests,
  respondToJoinRequest,
  type JoinRequestWithRide,
} from "./joinRequestService";
import { RequestStatusChip } from "./RequestStatusChip";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: JoinRequestWithRide[] };

const pendingFirst = (a: JoinRequestWithRide, b: JoinRequestWithRide) => {
  const aPending = a.request.status === "pending" ? 0 : 1;
  const bPending = b.request.status === "pending" ? 0 : 1;
  if (aPending !== bPending) return aPending - bPending;
  return b.request.createdAt.getTime() - a.request.createdAt.getTime();
};

/** Host view: every incoming request across the host's rides, with accept/reject. */
export function IncomingRequestsPanel({ uid }: { uid: string }) {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notices, setNotices] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const result = await listIncomingRequests(uid);
        if (!active) return;
        if (result.ok) {
          setLoad({ status: "ready", items: [...result.data].sort(pendingFirst) });
          setRefreshError(null);
        } else {
          setLoad((current) =>
            current.status === "ready" ? current : { status: "error", message: result.message },
          );
          setRefreshError(result.message);
        }
      })();
      return () => {
        active = false;
      };
    }, [uid]),
  );

  const refresh = async () => {
    setRefreshing(true);
    const result = await listIncomingRequests(uid);
    setRefreshing(false);
    if (result.ok) {
      setLoad({ status: "ready", items: [...result.data].sort(pendingFirst) });
      setRefreshError(null);
    } else {
      setRefreshError(result.message);
    }
  };

  const respond = async (item: JoinRequestWithRide, action: "accept" | "reject") => {
    const key = item.request.id;
    setBusy(`${key}:${action}`);
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    const result = await respondToJoinRequest(item.request.rideId, item.request.riderId, action);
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
    setNotices((current) => ({
      ...current,
      [key]:
        action === "accept"
          ? `Accepted. ${item.request.seatsRequested} ${item.request.seatsRequested === 1 ? "seat" : "seats"} taken on this ride.`
          : "Rejected. The member sees this on their Activity tab.",
    }));
  };

  return (
    <View style={styles.section} testID="incoming-requests-panel">
      <View style={styles.headingRow}>
        <View style={styles.headingCopy}>
          <Text style={styles.eyebrow}>Ride requests</Text>
          <Text style={styles.title}>Incoming requests</Text>
        </View>
        {load.status === "ready" ? (
          <Button
            label="Refresh"
            variant="ghost"
            loading={refreshing}
            onPress={() => void refresh()}
            testID="incoming-requests-refresh"
          />
        ) : null}
      </View>

      {refreshError ? (
        <NoticeBanner
          tone="error"
          title="Couldn't refresh requests"
          message={refreshError}
          testID="incoming-requests-refresh-error"
        />
      ) : null}

      {load.status === "loading" ? (
        <View style={styles.stateCard} testID="incoming-requests-loading">
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.caption}>Loading requests…</Text>
        </View>
      ) : load.status === "error" ? (
        <>
          <NoticeBanner
            tone="error"
            title="Couldn't load requests"
            message={load.message}
            testID="incoming-requests-error"
          />
          <Button label="Try again" variant="secondary" onPress={() => void refresh()} />
        </>
      ) : load.items.length === 0 ? (
        <View style={styles.stateCard} testID="incoming-requests-empty">
          <Text style={styles.emptyTitle}>No requests yet</Text>
          <Text style={styles.caption}>
            When a member asks to join one of your rides, it will appear here for you to accept or
            reject.
          </Text>
        </View>
      ) : (
        load.items.map((item) => {
          const key = item.request.id;
          const pending = item.request.status === "pending";
          const ride = item.ride;
          const notice = notices[key];
          const error = errors[key];
          return (
            <View key={key} style={styles.card} testID={`incoming-request-${key}`}>
              <View style={styles.cardHeader}>
                <View style={styles.memberBlock}>
                  <Text style={styles.memberName} testID={`incoming-request-name-${key}`}>
                    {item.request.riderName}
                  </Text>
                  {item.request.riderVerified ? (
                    <VerifiedBadge testID={`incoming-request-verified-${key}`} />
                  ) : (
                    <Text style={styles.caption}>Verification not recorded</Text>
                  )}
                </View>
                <RequestStatusChip
                  status={item.request.status}
                  testID={`incoming-request-status-${key}`}
                />
              </View>

              <Text style={styles.route}>
                {ride
                  ? `${ride.origin.city} → ${ride.destination.city} · ${formatDeparture(ride.departureAt)}`
                  : "This ride is no longer available"}
              </Text>

              <Text style={styles.summary}>
                {item.request.seatsRequested}{" "}
                {item.request.seatsRequested === 1 ? "seat" : "seats"} ·{" "}
                {formatRupees(item.request.totalContribution)} contribution (
                {formatRupees(item.request.contributionPerSeat)} per seat)
              </Text>
              <Text style={styles.caption}>Requested {formatDeparture(item.request.createdAt)}</Text>

              {notice ? (
                <NoticeBanner
                  tone="success"
                  title={notice}
                  testID={`incoming-request-notice-${key}`}
                />
              ) : null}
              {error ? (
                <NoticeBanner
                  tone="error"
                  title="Couldn't update this request"
                  message={error}
                  testID={`incoming-request-error-${key}`}
                />
              ) : null}

              {pending ? (
                <View style={styles.actions}>
                  <Button
                    label="Accept"
                    loading={busy === `${key}:accept`}
                    disabled={busy !== null}
                    onPress={() => void respond(item, "accept")}
                    testID={`incoming-request-accept-${key}`}
                    style={styles.actionButton}
                  />
                  <Button
                    label="Reject"
                    variant="secondary"
                    loading={busy === `${key}:reject`}
                    disabled={busy !== null}
                    onPress={() => void respond(item, "reject")}
                    testID={`incoming-request-reject-${key}`}
                    style={styles.actionButton}
                  />
                </View>
              ) : (
                <Text style={styles.caption}>{requestStatusExplanation(item.request.status)}</Text>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  headingCopy: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    ...typography.eyebrow,
  },
  title: {
    fontSize: 21,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.2,
  },
  stateCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
    alignItems: "flex-start",
  },
  emptyTitle: {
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
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  memberBlock: {
    flex: 1,
    gap: spacing.xs,
  },
  memberName: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  route: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  summary: {
    fontSize: 14,
    color: colors.inkSoft,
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
