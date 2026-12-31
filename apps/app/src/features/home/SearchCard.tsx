import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { TabIcon } from "@/components/TabIcon";
import { TextField } from "@/components/TextField";
import {
  buildTravelDateOptions,
  dateOptionFor,
  toIsoDate,
  type TravelDateOption,
} from "@/features/search/searchDates";
import { colors, radii, shadows, spacing, typography } from "@/theme";

export interface RideSearch {
  from: string;
  to: string;
  date: string;
  seats: number;
}

export const MIN_PASSENGERS = 1;
export const MAX_PASSENGERS = 6;
const DATE_OPTION_COUNT = 7;

interface SearchCardProps {
  onSearch: (search: RideSearch) => void;
}

interface SearchErrors {
  from?: string;
  to?: string;
}

export function SearchCard({ onSearch }: SearchCardProps) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [date, setDate] = useState(() => toIsoDate(new Date()));
  const [seats, setSeats] = useState(MIN_PASSENGERS);
  const [errors, setErrors] = useState<SearchErrors>({});

  const baseOptions = buildTravelDateOptions(DATE_OPTION_COUNT);
  const extraOption = baseOptions.some((option) => option.iso === date)
    ? null
    : dateOptionFor(date);
  const dateOptions: TravelDateOption[] = extraOption ? [extraOption, ...baseOptions] : baseOptions;

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
    setErrors({});
  };

  const handleSearch = () => {
    const fromCity = from.trim();
    const toCity = to.trim();
    const nextErrors: SearchErrors = {};
    if (!fromCity) {
      nextErrors.from = "Enter the city you're starting from.";
    }
    if (!toCity) {
      nextErrors.to = "Enter the city you're travelling to.";
    }
    if (fromCity && toCity && fromCity.toLowerCase() === toCity.toLowerCase()) {
      nextErrors.to = "Destination should be different from the starting city.";
    }
    setErrors(nextErrors);
    if (nextErrors.from || nextErrors.to) {
      return;
    }
    onSearch({ from: fromCity, to: toCity, date, seats });
  };

  return (
    <View style={styles.card} testID="ride-search-card">
      <View style={styles.cardHeader}>
        <View style={styles.headerIcon}>
          <TabIcon name="search" color={colors.primaryText} size={18} />
        </View>
        <View style={styles.headerCopy}>
          <Text style={styles.cardTitle}>Find your ride</Text>
          <Text style={styles.cardSubtitle}>Search intercity rides along your route.</Text>
        </View>
      </View>

      <View style={styles.cities}>
        <TextField
          label="From"
          placeholder="Starting city, e.g. Pune"
          value={from}
          onChangeText={(value) => {
            setFrom(value);
            if (errors.from) {
              setErrors((current) => ({ ...current, from: undefined }));
            }
          }}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="next"
          error={errors.from}
          testID="from-city-input"
        />
        <TextField
          label="To"
          placeholder="Destination city, e.g. Mumbai"
          value={to}
          onChangeText={(value) => {
            setTo(value);
            if (errors.to) {
              setErrors((current) => ({ ...current, to: undefined }));
            }
          }}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={handleSearch}
          error={errors.to}
          testID="to-city-input"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Swap from and to cities"
          onPress={handleSwap}
          testID="swap-cities-button"
          style={({ pressed }) => [styles.swapButton, pressed && styles.swapButtonPressed]}
        >
          <View style={styles.swapGlyph}>
            <View style={styles.swapRow}>
              <View style={styles.swapLine} />
              <View style={styles.swapHeadRight} />
            </View>
            <View style={styles.swapRow}>
              <View style={styles.swapHeadLeft} />
              <View style={styles.swapLine} />
            </View>
          </View>
        </Pressable>
      </View>

      <View style={styles.group}>
        <Text style={styles.groupLabel}>Travel date</Text>
        <View style={styles.dateRow}>
          {dateOptions.map((option) => {
            const selected = option.iso === date;
            return (
              <Pressable
                key={option.iso}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={option.longLabel}
                onPress={() => setDate(option.iso)}
                testID={`date-option-${option.iso}`}
                style={[styles.dateChip, selected && styles.dateChipSelected]}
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
        </View>
      </View>

      <View style={styles.passengerRow}>
        <View style={styles.passengerCopy}>
          <Text style={styles.groupLabel}>Passengers</Text>
          <Text style={styles.passengerHint}>
            {seats === 1 ? "1 seat needed" : `${seats} seats needed`}
          </Text>
        </View>
        <View style={styles.stepper}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove a passenger"
            accessibilityState={{ disabled: seats <= MIN_PASSENGERS }}
            disabled={seats <= MIN_PASSENGERS}
            onPress={() => setSeats((current) => Math.max(MIN_PASSENGERS, current - 1))}
            testID="passenger-decrement"
            style={[styles.stepperButton, seats <= MIN_PASSENGERS && styles.stepperButtonDisabled]}
          >
            <View style={styles.minusBar} />
          </Pressable>
          <Text
            style={styles.stepperValue}
            accessibilityLabel={`${seats} ${seats === 1 ? "passenger" : "passengers"}`}
            testID="passenger-count"
          >
            {seats}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a passenger"
            accessibilityState={{ disabled: seats >= MAX_PASSENGERS }}
            disabled={seats >= MAX_PASSENGERS}
            onPress={() => setSeats((current) => Math.min(MAX_PASSENGERS, current + 1))}
            testID="passenger-increment"
            style={[styles.stepperButton, seats >= MAX_PASSENGERS && styles.stepperButtonDisabled]}
          >
            <View style={styles.minusBar} />
            <View style={styles.plusBar} />
          </Pressable>
        </View>
      </View>

      <Button label="Search Rides" onPress={handleSearch} testID="search-rides-button" />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.lg,
    ...shadows.card,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.2,
  },
  cardSubtitle: {
    ...typography.caption,
  },
  cities: {
    position: "relative",
    gap: spacing.md,
  },
  swapButton: {
    position: "absolute",
    right: spacing.md,
    top: 66,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  swapButtonPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  swapGlyph: {
    gap: 4,
  },
  swapRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
  },
  swapLine: {
    width: 12,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.primaryText,
  },
  swapHeadRight: {
    width: 0,
    height: 0,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderLeftWidth: 5,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: colors.primaryText,
  },
  swapHeadLeft: {
    width: 0,
    height: 0,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderRightWidth: 5,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderRightColor: colors.primaryText,
  },
  group: {
    gap: spacing.sm,
  },
  groupLabel: typography.label,
  dateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    paddingVertical: 2,
  },
  dateChip: {
    minWidth: 68,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    gap: 2,
  },
  dateChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  dateWeekday: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.muted,
  },
  dateDay: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  dateTextSelected: {
    color: colors.onPrimary,
  },
  passengerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  passengerCopy: {
    flex: 1,
    gap: 2,
  },
  passengerHint: {
    ...typography.caption,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  stepperButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperButtonDisabled: {
    opacity: 0.4,
  },
  minusBar: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.primaryText,
  },
  plusBar: {
    position: "absolute",
    width: 2.5,
    height: 14,
    borderRadius: 2,
    backgroundColor: colors.primaryText,
  },
  stepperValue: {
    minWidth: 24,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
  },
});
