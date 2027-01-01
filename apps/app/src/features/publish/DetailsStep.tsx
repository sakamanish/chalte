import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { TextField } from "@/components/TextField";
import { buildTravelDateOptions } from "@/features/search/searchDates";
import { colors, radii, spacing } from "@/theme";

import {
  RIDE_CONTRIBUTION_RATE_PER_KM,
  RIDE_MAX_CONTRIBUTION,
  RIDE_MAX_NOTES,
  RIDE_MAX_SEATS,
  RIDE_MIN_SEATS,
  formatDistanceKm,
  formatRupees,
  parseWholeNumber,
  type PublishErrors,
} from "../rides/rideCore";
import { TimeSelector } from "./TimeSelector";

export type RouteDistanceState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; km: number }
  | { status: "unavailable"; message: string };

function DistanceCard({ distance }: { distance: RouteDistanceState }) {
  if (distance.status === "idle") return null;
  if (distance.status === "ready") {
    return (
      <View style={styles.distanceCard} testID="publish-distance">
        <Text style={styles.distanceValue}>Route distance · {formatDistanceKm(distance.km)}</Text>
        <Text style={styles.distanceCaption}>Road distance between your two places.</Text>
      </View>
    );
  }
  if (distance.status === "loading") {
    return (
      <View style={styles.distanceCard} testID="publish-distance-loading">
        <Text style={styles.distanceValue}>Calculating route distance…</Text>
      </View>
    );
  }
  return (
    <View style={styles.distanceCard} testID="publish-distance-unavailable">
      <Text style={styles.distanceValue}>Route distance unavailable</Text>
      <Text style={styles.distanceCaption}>{distance.message}</Text>
    </View>
  );
}

interface DetailsStepProps {
  date: string;
  time: string;
  seats: number;
  contributionText: string;
  notes: string;
  errors: PublishErrors;
  distance: RouteDistanceState;
  suggested: number | null;
  contributionEdited: boolean;
  onUseSuggested: () => void;
  onChange: (patch: {
    date?: string;
    time?: string;
    seats?: number;
    contributionText?: string;
    notes?: string;
  }) => void;
}

const DATE_OPTION_COUNT = 14;

export function DetailsStep({
  date,
  time,
  seats,
  contributionText,
  notes,
  errors,
  distance,
  suggested,
  contributionEdited,
  onUseSuggested,
  onChange,
}: DetailsStepProps) {
  const [dateOptions] = useState(() => buildTravelDateOptions(DATE_OPTION_COUNT));

  const changeSeats = (delta: number) => {
    const current = Number.isInteger(seats) ? seats : RIDE_MIN_SEATS;
    const next = Math.min(RIDE_MAX_SEATS, Math.max(RIDE_MIN_SEATS, current + delta));
    onChange({ seats: next });
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.fieldGroup}>
        <Text style={styles.groupLabel}>Travel date</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dateRow}
        >
          {dateOptions.map((option) => {
            const selected = option.iso === date;
            return (
              <Pressable
                key={option.iso}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => onChange({ date: option.iso })}
                style={({ pressed }) => [
                  styles.dateChip,
                  selected && styles.dateChipSelected,
                  pressed && styles.pressed,
                ]}
                testID={`publish-date-${option.iso}`}
              >
                <Text style={[styles.dateWeekday, selected && styles.dateTextSelected]}>
                  {option.weekday}
                </Text>
                <Text style={[styles.dateDay, selected && styles.dateTextSelected]}>
                  {option.dayLabel}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {errors.date ? (
          <Text style={styles.errorText} testID="publish-date-error">
            {errors.date}
          </Text>
        ) : null}
      </View>

      <TimeSelector value={time} error={errors.time ?? null} onChange={(next) => onChange({ time: next })} />

      <DistanceCard distance={distance} />

      <View style={styles.fieldGroup}>
        <Text style={styles.groupLabel}>Seats you can offer</Text>
        <View style={styles.stepperRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Offer one seat fewer"
            onPress={() => changeSeats(-1)}
            disabled={seats <= RIDE_MIN_SEATS}
            style={({ pressed }) => [
              styles.stepperButton,
              seats <= RIDE_MIN_SEATS && styles.stepperDisabled,
              pressed && styles.pressed,
            ]}
            testID="publish-seats-decrease"
          >
            <Text style={styles.stepperSymbol}>−</Text>
          </Pressable>
          <Text style={styles.seatsValue} testID="publish-seats-value">
            {Number.isInteger(seats) ? seats : "—"}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Offer one more seat"
            onPress={() => changeSeats(1)}
            disabled={seats >= RIDE_MAX_SEATS}
            style={({ pressed }) => [
              styles.stepperButton,
              seats >= RIDE_MAX_SEATS && styles.stepperDisabled,
              pressed && styles.pressed,
            ]}
            testID="publish-seats-increase"
          >
            <Text style={styles.stepperSymbol}>+</Text>
          </Pressable>
          <Text style={styles.stepperHint}>
            Up to {RIDE_MAX_SEATS} seats per ride
          </Text>
        </View>
        {errors.seats ? (
          <Text style={styles.errorText} testID="publish-seats-error">
            {errors.seats}
          </Text>
        ) : null}
      </View>

      <TextField
        label="Contribution per seat (₹)"
        placeholder={suggested !== null ? String(suggested) : "e.g. 450"}
        value={contributionText}
        onChangeText={(text) => onChange({ contributionText: text })}
        keyboardType="number-pad"
        prefix={<Text style={styles.prefix}>₹</Text>}
        hint={
          suggested !== null && distance.status === "ready"
            ? `Suggested ${formatRupees(suggested)} for ${formatDistanceKm(distance.km)} at ${formatRupees(RIDE_CONTRIBUTION_RATE_PER_KM)}/km per seat. You can change this amount.`
            : `Whole rupees, from 0 to ${RIDE_MAX_CONTRIBUTION}. Split the travel cost, not a fare.`
        }
        error={errors.contribution ?? null}
        testID="publish-contribution"
      />
      {suggested !== null && contributionEdited && parseWholeNumber(contributionText) !== suggested ? (
        <Pressable
          accessibilityRole="button"
          onPress={onUseSuggested}
          style={({ pressed }) => [styles.suggestedButton, pressed && styles.pressed]}
          testID="publish-use-suggested"
        >
          <Text style={styles.suggestedButtonText}>Use suggested {formatRupees(suggested)}</Text>
        </Pressable>
      ) : null}

      <TextField
        label="Note for co-travellers (optional)"
        placeholder="e.g. Pickup near the station, one bag per person"
        value={notes}
        onChangeText={(text) => onChange({ notes: text })}
        multiline
        maxLength={RIDE_MAX_NOTES + 20}
        hint={`${notes.trim().length}/${RIDE_MAX_NOTES} characters`}
        error={errors.notes ?? null}
        testID="publish-notes"
      />
    </View>
  );
}

export function parseContribution(text: string): number {
  return parseWholeNumber(text);
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.md,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  groupLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  dateRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  dateChip: {
    minWidth: 74,
    alignItems: "center",
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  dateChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceMuted,
  },
  dateWeekday: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.muted,
  },
  dateDay: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  dateTextSelected: {
    color: colors.ink,
  },
  pressed: {
    opacity: 0.8,
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  stepperButton: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  stepperDisabled: {
    opacity: 0.4,
  },
  stepperSymbol: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.ink,
  },
  seatsValue: {
    minWidth: 28,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
  },
  stepperHint: {
    flexShrink: 1,
    fontSize: 12,
    color: colors.muted,
  },
  prefix: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  distanceCard: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: 2,
  },
  distanceValue: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  distanceCaption: {
    fontSize: 12,
    color: colors.muted,
  },
  suggestedButton: {
    alignSelf: "flex-start",
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  suggestedButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  errorText: {
    fontSize: 12,
    color: colors.error,
  },
});
