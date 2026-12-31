import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

import {
  combineDateAndTime,
  describeVehicleSummary,
  formatDeparture,
  formatRupees,
  type RideDraft,
} from "../rides/rideCore";

interface ReviewStepProps {
  draft: RideDraft;
  hostName?: string | null;
}

export function ReviewStep({ draft, hostName }: ReviewStepProps) {
  const departure = combineDateAndTime(draft.date, draft.time);
  const rows: { label: string; value: string; testID?: string }[] = [
    { label: "From", value: draft.origin?.name ?? "—", testID: "publish-review-origin" },
    { label: "To", value: draft.destination?.name ?? "—", testID: "publish-review-destination" },
    {
      label: "Departs",
      value: departure ? formatDeparture(departure) : "—",
      testID: "publish-review-departure",
    },
    { label: "Vehicle", value: describeVehicleSummary(draft.vehicle), testID: "publish-review-vehicle" },
    {
      label: "Seats offered",
      value: `${Number.isInteger(draft.seats) ? draft.seats : "—"}`,
      testID: "publish-review-seats",
    },
    {
      label: "Contribution per seat",
      value: Number.isInteger(draft.contribution) ? formatRupees(draft.contribution) : "—",
      testID: "publish-review-contribution",
    },
  ];
  const notes = draft.notes.trim();

  return (
    <View style={styles.wrapper}>
      <Text style={styles.intro}>
        Check the details below. When you publish, co-travellers searching this route on that
        date will see your ride.
      </Text>

      <View style={styles.card}>
        {rows.map((row, index) => (
          <View key={row.label} style={[styles.row, index > 0 && styles.rowDivider]}>
            <Text style={styles.label}>{row.label}</Text>
            <Text style={styles.value} testID={row.testID}>
              {row.value}
            </Text>
          </View>
        ))}
        {notes ? (
          <View style={[styles.row, styles.rowDivider]}>
            <Text style={styles.label}>Note</Text>
            <Text style={styles.value} testID="publish-review-notes">
              {notes}
            </Text>
          </View>
        ) : null}
      </View>

      {hostName ? (
        <Text style={styles.hostLine} testID="publish-review-host">
          Hosted by {hostName}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.md,
  },
  intro: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
    flexShrink: 0,
  },
  value: {
    flex: 1,
    textAlign: "right",
    fontSize: 15,
    fontWeight: "600",
    color: colors.ink,
  },
  hostLine: {
    fontSize: 13,
    color: colors.muted,
  },
});
