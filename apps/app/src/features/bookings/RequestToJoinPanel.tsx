import type { JoinRequestRecord, RideRecord } from "@chalte/types";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { formatRupees } from "@/features/rides/rideCore";
import { colors, radii, spacing, typography } from "@/theme";

import {
  clampSeats,
  currentTimeMs,
  isActiveRequestStatus,
  requestAvailability,
  requestStatusExplanation,
  seatChoices,
  totalContribution,
} from "./joinRequestCore";
import {
  cancelJoinRequest,
  createJoinRequest,
  fetchJoinRequest,
} from "./joinRequestService";
import { RequestStatusChip } from "./RequestStatusChip";

type RequestLoad =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; request: JoinRequestRecord | null };

export function RequestToJoinPanel({
  ride,
  uid,
}: {
  ride: RideRecord;
  uid: string;
}) {
  const [load, setLoad] = useState<RequestLoad>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState<"request" | "cancel" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isHost = ride.driverId === uid;

  useEffect(() => {
    if (isHost) return;
    let active = true;
    void (async () => {
      const result = await fetchJoinRequest(ride.id, uid);
      if (!active) return;
      if (result.ok) {
        setLoad({ status: "ready", request: result.data });
      } else {
        setLoad({ status: "error", message: result.message });
      }
    })();
    return () => {
      active = false;
    };
  }, [ride.id, uid, attempt, isHost]);

  const refresh = useCallback(() => {
    setLoad({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  if (isHost) {
    return (
      <View style={styles.card} testID="join-panel-host">
        <Text style={styles.title}>You are hosting this ride</Text>
        <Text style={styles.body}>
          Incoming requests for your rides are listed under Ride hosts → Incoming requests.
        </Text>
      </View>
    );
  }

  if (load.status === "loading") {
    return (
      <View style={styles.card} testID="join-panel-loading">
        <View style={styles.row}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingText}>Checking your request…</Text>
        </View>
      </View>
    );
  }

  if (load.status === "error") {
    return (
      <View style={styles.card} testID="join-panel-load-error">
        <NoticeBanner tone="error" title="Couldn't check your request" message={load.message} />
        <Button label="Try again" variant="secondary" onPress={refresh} />
      </View>
    );
  }

  const request = load.request;

  if (request && isActiveRequestStatus(request.status)) {
    const cancel = async () => {
      setBusy("cancel");
      setActionError(null);
      const result = await cancelJoinRequest(ride.id);
      setBusy(null);
      if (!result.ok) {
        setActionError(result.message);
        return;
      }
      setLoad({
        status: "ready",
        request: { ...request, status: "cancelled", updatedAt: new Date() },
      });
      setNotice("Your request was cancelled. You can send a new one any time while seats last.");
    };

    return (
      <View style={styles.card} testID="join-panel-status">
        <View style={styles.headerRow}>
          <Text style={styles.title}>Your request</Text>
          <RequestStatusChip status={request.status} testID="join-panel-status-chip" />
        </View>
        <Text style={styles.body} testID="join-panel-status-message">
          {requestStatusExplanation(request.status)}
        </Text>
        <Text style={styles.summary} testID="join-panel-status-summary">
          {request.seatsRequested} {request.seatsRequested === 1 ? "seat" : "seats"} ·{" "}
          {formatRupees(request.totalContribution)} contribution
        </Text>
        {notice ? <NoticeBanner tone="success" title={notice} testID="join-panel-notice" /> : null}
        {actionError ? (
          <NoticeBanner tone="error" title="Couldn't cancel your request" message={actionError} />
        ) : null}
        {request.status === "pending" ? (
          <>
            <Button
              label="Cancel request"
              variant="secondary"
              loading={busy === "cancel"}
              disabled={busy !== null}
              onPress={() => void cancel()}
              testID="join-cancel-button"
            />
            <Text style={styles.caption}>
              Waiting for the host to accept or reject. You can cancel until they respond.
            </Text>
          </>
        ) : null}
      </View>
    );
  }

  const availability = requestAvailability(ride, uid, currentTimeMs());
  const choices = seatChoices(ride.seatsAvailable);
  const selectedSeats = choices.length > 0 ? clampSeats(seats, ride.seatsAvailable) : 0;
  const total = totalContribution(selectedSeats, ride.expensePerSeat);

  const submit = async () => {
    if (selectedSeats < 1) return;
    setBusy("request");
    setActionError(null);
    const result = await createJoinRequest(ride.id, selectedSeats);
    if (result.ok) {
      // Re-read the stored request so the status card shows the server's record.
      const stored = await fetchJoinRequest(ride.id, uid);
      setBusy(null);
      if (stored.ok) {
        setLoad({ status: "ready", request: stored.data });
        setNotice("Request sent. The host will accept or reject it.");
      } else {
        refresh();
      }
    } else {
      setBusy(null);
      setActionError(result.message);
    }
  };

  return (
    <View style={styles.card} testID="join-panel">
      <Text style={styles.title}>Request to join</Text>

      {notice ? <NoticeBanner tone="success" title={notice} testID="join-panel-notice" /> : null}

      {request ? (
        <View style={styles.previousRow} testID="join-panel-previous">
          <RequestStatusChip status={request.status} testID="join-panel-previous-chip" />
          <Text style={styles.caption}>{requestStatusExplanation(request.status)}</Text>
        </View>
      ) : null}

      {!availability.ok ? (
        <NoticeBanner
          tone="warning"
          title="Requests are closed for this ride"
          message={availability.reason}
          testID="join-panel-closed"
        />
      ) : (
        <>
          <View style={styles.seatRow}>
            <View style={styles.seatCopy}>
              <Text style={styles.label}>Seats you need</Text>
              <Text style={styles.caption}>
                {ride.seatsAvailable} of {ride.seatsTotal} {ride.seatsTotal === 1 ? "seat" : "seats"}{" "}
                available
              </Text>
            </View>
            <View style={styles.stepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease seats"
                accessibilityState={{ disabled: selectedSeats <= 1 || busy !== null }}
                disabled={selectedSeats <= 1 || busy !== null}
                onPress={() => setSeats(Math.max(1, selectedSeats - 1))}
                style={[
                  styles.stepButton,
                  (selectedSeats <= 1 || busy !== null) && styles.stepButtonDisabled,
                ]}
                testID="join-seats-decrease"
              >
                <Text style={styles.stepSymbol}>−</Text>
              </Pressable>
              <Text
                style={styles.seatValue}
                accessibilityLabel={`${selectedSeats} seats selected`}
                testID="join-seats-value"
              >
                {selectedSeats}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase seats"
                accessibilityState={{
                  disabled: selectedSeats >= choices[choices.length - 1] || busy !== null,
                }}
                disabled={selectedSeats >= choices[choices.length - 1] || busy !== null}
                onPress={() => setSeats(Math.min(choices[choices.length - 1], selectedSeats + 1))}
                style={[
                  styles.stepButton,
                  (selectedSeats >= choices[choices.length - 1] || busy !== null) &&
                    styles.stepButtonDisabled,
                ]}
                testID="join-seats-increase"
              >
                <Text style={styles.stepSymbol}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.contributionBox} testID="join-contribution">
            <View style={styles.contributionRow}>
              <Text style={styles.caption}>Contribution per seat</Text>
              <Text style={styles.contributionValue}>{formatRupees(ride.expensePerSeat)}</Text>
            </View>
            <View style={styles.contributionRow}>
              <Text style={styles.label}>Total contribution</Text>
              <Text style={styles.totalValue} testID="join-total">
                {formatRupees(total)}
              </Text>
            </View>
            <Text style={styles.caption}>
              Paid to the host directly; Chalte does not process payments.
            </Text>
          </View>

          {actionError ? (
            <NoticeBanner
              tone="error"
              title="Couldn't send your request"
              message={actionError}
              testID="join-panel-error"
            />
          ) : null}

          <Button
            label={
              selectedSeats === 1
                ? "Request to Join"
                : `Request ${selectedSeats} seats to Join`
            }
            loading={busy === "request"}
            disabled={busy !== null || selectedSeats < 1}
            onPress={() => void submit()}
            testID="join-request-button"
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    flexWrap: "wrap",
  },
  previousRow: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
  },
  summary: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  label: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.ink,
  },
  caption: {
    ...typography.caption,
  },
  loadingText: {
    ...typography.caption,
  },
  seatRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  seatCopy: {
    flex: 1,
    gap: 2,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  stepButtonDisabled: {
    opacity: 0.4,
  },
  stepSymbol: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.ink,
    lineHeight: 24,
  },
  seatValue: {
    minWidth: 28,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
  },
  contributionBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  contributionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  contributionValue: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.primaryText,
  },
});
