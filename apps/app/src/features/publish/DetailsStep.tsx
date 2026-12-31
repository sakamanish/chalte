import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { TextField } from "@/components/TextField";
import { buildTravelDateOptions } from "@/features/search/searchDates";
import { colors, radii, spacing } from "@/theme";

import {
  RIDE_MAX_CONTRIBUTION,
  RIDE_MAX_NOTES,
  RIDE_MAX_SEATS,
  RIDE_MIN_SEATS,
  parseWholeNumber,
  type PublishErrors,
} from "../rides/rideCore";

interface DetailsStepProps {
  date: string;
  time: string;
  seats: number;
  contributionText: string;
  notes: string;
  errors: PublishErrors;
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

      <TextField
        label="Departure time"
        placeholder="HH:MM, e.g. 08:30"
        value={time}
        onChangeText={(text) => onChange({ time: text })}
        keyboardType="numbers-and-punctuation"
        autoCorrect={false}
        maxLength={5}
        hint="24-hour clock, local time."
        error={errors.time ?? null}
        testID="publish-departure-time"
      />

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
        label="Contribution per seat"
        placeholder="e.g. 450"
        value={contributionText}
        onChangeText={(text) => onChange({ contributionText: text })}
        keyboardType="number-pad"
        prefix={<Text style={styles.prefix}>₹</Text>}
        hint={`Whole rupees, from 0 to ${RIDE_MAX_CONTRIBUTION}. Split the travel cost, not a fare.`}
        error={errors.contribution ?? null}
        testID="publish-contribution"
      />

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
  errorText: {
    fontSize: 12,
    color: colors.error,
  },
});
