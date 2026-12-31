import type { PlaceLocation } from "@chalte/types";
import { useReducer, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { TabIcon } from "@/components/TabIcon";
import { LocationAutocompleteField } from "@/features/location/LocationAutocompleteField";
import { getGeocodingProvider } from "@/features/location/geocoding";
import {
  EMPTY_SELECTION,
  selectionReducer,
  type EndpointField,
} from "@/features/location/selectionCore";
import { usePlaceAutocomplete } from "@/features/location/usePlaceAutocomplete";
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
  /** Chosen origin, with its coordinates, when picked from suggestions. */
  origin?: PlaceLocation;
  /** Chosen destination, with its coordinates, when picked from suggestions. */
  destination?: PlaceLocation;
}

export const MIN_PASSENGERS = 1;
export const MAX_PASSENGERS = 6;
const DATE_OPTION_COUNT = 7;

interface SearchCardProps {
  onSearch: (search: RideSearch) => void;
  onViewMap?: (origin: PlaceLocation, destination: PlaceLocation) => void;
}

type SearchErrors = Partial<Record<EndpointField, string>>;

function otherField(field: EndpointField): EndpointField {
  return field === "origin" ? "destination" : "origin";
}

export function SearchCard({ onSearch, onViewMap }: SearchCardProps) {
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const [selection, dispatch] = useReducer(selectionReducer, EMPTY_SELECTION);
  const [activeField, setActiveField] = useState<EndpointField | null>(null);
  const [date, setDate] = useState(() => toIsoDate(new Date()));
  const [seats, setSeats] = useState(MIN_PASSENGERS);
  const [errors, setErrors] = useState<SearchErrors>({});
  const [provider] = useState(() => getGeocodingProvider());

  const originAutocomplete = usePlaceAutocomplete(fromText, selection.origin?.name ?? null, provider);
  const destinationAutocomplete = usePlaceAutocomplete(
    toText,
    selection.destination?.name ?? null,
    provider,
  );

  const baseOptions = buildTravelDateOptions(DATE_OPTION_COUNT);
  const extraOption = baseOptions.some((option) => option.iso === date)
    ? null
    : dateOptionFor(date);
  const dateOptions: TravelDateOption[] = extraOption ? [extraOption, ...baseOptions] : baseOptions;

  const textFor = (field: EndpointField) => (field === "origin" ? fromText : toText);
  const setTextFor = (field: EndpointField, text: string) => {
    if (field === "origin") setFromText(text);
    else setToText(text);
  };

  const handleChangeText = (field: EndpointField, text: string) => {
    setTextFor(field, text);
    setActiveField(field);
    // Editing a picked place drops its coordinates until a new suggestion is chosen.
    if (selection[field]) {
      dispatch({ type: "clear", field });
    }
    if (errors[field]) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  const handleFocus = (field: EndpointField) => {
    setActiveField(field);
  };

  const handleClear = (field: EndpointField) => {
    setTextFor(field, "");
    dispatch({ type: "clear", field });
    setActiveField(field);
    if (errors[field]) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  const handleSelect = (field: EndpointField, place: PlaceLocation) => {
    dispatch({ type: "select", field, place });
    setTextFor(field, place.name);
    if (errors[field]) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
    const nextField = otherField(field);
    setActiveField(selection[nextField] || textFor(nextField).length > 0 ? null : nextField);
  };

  const handleSwap = () => {
    setFromText(toText);
    setToText(fromText);
    dispatch({ type: "swap" });
    setActiveField(null);
    setErrors({});
  };

  const handleSearch = () => {
    const fromCity = fromText.trim();
    const toCity = toText.trim();
    const nextErrors: SearchErrors = {};
    if (!fromCity) {
      nextErrors.origin = "Enter the city you're starting from.";
    }
    if (!toCity) {
      nextErrors.destination = "Enter the city you're travelling to.";
    }
    if (fromCity && toCity && fromCity.toLowerCase() === toCity.toLowerCase()) {
      nextErrors.destination = "Destination should be different from the starting city.";
    }
    setErrors(nextErrors);
    if (nextErrors.origin || nextErrors.destination) {
      return;
    }
    setActiveField(null);
    onSearch({
      from: fromCity,
      to: toCity,
      date,
      seats,
      ...(selection.origin ? { origin: selection.origin } : {}),
      ...(selection.destination ? { destination: selection.destination } : {}),
    });
  };

  const mapOrigin = selection.origin;
  const mapDestination = selection.destination;
  const canPreviewMap = Boolean(onViewMap && mapOrigin && mapDestination);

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
        <View style={styles.fieldsColumn}>
          <LocationAutocompleteField
            field="origin"
            label="From"
            placeholder="Starting city, e.g. Pune"
            value={fromText}
            selected={selection.origin}
            active={activeField === "origin"}
            autocomplete={originAutocomplete}
            error={errors.origin}
            returnKeyType="next"
            onChangeText={(text) => handleChangeText("origin", text)}
            onFocus={() => handleFocus("origin")}
            onClear={() => handleClear("origin")}
            onSelect={(place) => handleSelect("origin", place)}
            onRetry={originAutocomplete.retry}
          />
          <LocationAutocompleteField
            field="destination"
            label="To"
            placeholder="Destination city, e.g. Mumbai"
            value={toText}
            selected={selection.destination}
            active={activeField === "destination"}
            autocomplete={destinationAutocomplete}
            error={errors.destination}
            returnKeyType="done"
            onChangeText={(text) => handleChangeText("destination", text)}
            onFocus={() => handleFocus("destination")}
            onClear={() => handleClear("destination")}
            onSelect={(place) => handleSelect("destination", place)}
            onRetry={destinationAutocomplete.retry}
            onSubmitEditing={handleSearch}
          />
        </View>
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
          <Text style={styles.groupLabel}>Seats needed</Text>
          <Text style={styles.passengerHint}>
            {seats === 1 ? "1 seat needed" : `${seats} seats needed`}
          </Text>
        </View>
        <View style={styles.stepper}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove a seat"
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
            accessibilityLabel={`${seats} ${seats === 1 ? "seat" : "seats"}`}
            testID="passenger-count"
          >
            {seats}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a seat"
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

      {canPreviewMap && onViewMap && mapOrigin && mapDestination ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Preview selected route on map"
          onPress={() => onViewMap(mapOrigin, mapDestination)}
          testID="view-route-map-button"
          style={({ pressed }) => [styles.mapLink, pressed && styles.swapButtonPressed]}
        >
          <Text style={styles.mapLinkText}>Preview this route on the map</Text>
        </Pressable>
      ) : null}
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
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  fieldsColumn: {
    flex: 1,
    minWidth: 0,
    gap: spacing.md,
  },
  swapButton: {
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
  mapLink: {
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  mapLinkText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
});
