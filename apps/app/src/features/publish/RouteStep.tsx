import type { PlaceLocation } from "@chalte/types";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { LocationAutocompleteField } from "@/features/location/LocationAutocompleteField";
import { getGeocodingProvider } from "@/features/location/geocoding";
import { usePlaceAutocomplete } from "@/features/location/usePlaceAutocomplete";
import { colors, radii, spacing } from "@/theme";

import { formatCoordinates } from "./publishFormat";

interface RouteStepProps {
  origin: PlaceLocation | null;
  destination: PlaceLocation | null;
  /** Road distance label once both places are chosen, while it loads, or null. */
  distanceLabel: string | null;
  errors: { origin?: string; destination?: string };
  onOriginChange: (place: PlaceLocation | null) => void;
  onDestinationChange: (place: PlaceLocation | null) => void;
}

export function RouteStep({
  origin,
  destination,
  distanceLabel,
  errors,
  onOriginChange,
  onDestinationChange,
}: RouteStepProps) {
  const [provider] = useState(() => getGeocodingProvider());
  const [originText, setOriginText] = useState(origin?.name ?? "");
  const [destinationText, setDestinationText] = useState(destination?.name ?? "");
  const [activeField, setActiveField] = useState<"origin" | "destination" | null>(null);

  const originAutocomplete = usePlaceAutocomplete(originText, origin?.name ?? null, provider);
  const destinationAutocomplete = usePlaceAutocomplete(
    destinationText,
    destination?.name ?? null,
    provider,
  );

  const handleOriginText = (text: string) => {
    setOriginText(text);
    setActiveField("origin");
    if (origin && text !== origin.name) onOriginChange(null);
  };
  const handleDestinationText = (text: string) => {
    setDestinationText(text);
    setActiveField("destination");
    if (destination && text !== destination.name) onDestinationChange(null);
  };

  const swap = () => {
    const nextOrigin = destination;
    const nextDestination = origin;
    const nextOriginText = destinationText;
    const nextDestinationText = originText;
    onOriginChange(nextOrigin);
    onDestinationChange(nextDestination);
    setOriginText(nextOriginText);
    setDestinationText(nextDestinationText);
    setActiveField(null);
  };

  return (
    <View style={styles.wrapper}>
      <Text style={styles.intro}>
        Search for the city or area you are starting from and where you are heading. Pick a
        suggestion from the list so the exact location is saved with your ride.
      </Text>

      <LocationAutocompleteField
        field="origin"
        label="Starting from"
        placeholder="e.g. Pune"
        value={originText}
        selected={origin}
        active={activeField === "origin"}
        autocomplete={originAutocomplete}
        error={errors.origin ?? null}
        returnKeyType="next"
        onChangeText={handleOriginText}
        onFocus={() => setActiveField("origin")}
        onClear={() => {
          setOriginText("");
          onOriginChange(null);
        }}
        onSelect={(place) => {
          setOriginText(place.name);
          onOriginChange(place);
          setActiveField(null);
        }}
        onRetry={originAutocomplete.retry}
      />

      {origin ? (
        <Text style={styles.selectedCaption} testID="publish-origin-coordinates">
          {formatCoordinates(origin)}
        </Text>
      ) : null}

      <View style={styles.swapRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Swap starting point and destination"
          onPress={swap}
          disabled={!origin && !destination}
          style={({ pressed }) => [
            styles.swapButton,
            !origin && !destination && styles.swapDisabled,
            pressed && styles.swapPressed,
          ]}
          testID="publish-swap-button"
        >
          <Text style={styles.swapText}>⇅ Swap start and destination</Text>
        </Pressable>
      </View>

      <LocationAutocompleteField
        field="destination"
        label="Going to"
        placeholder="e.g. Mumbai"
        value={destinationText}
        selected={destination}
        active={activeField === "destination"}
        autocomplete={destinationAutocomplete}
        error={errors.destination ?? null}
        returnKeyType="done"
        onChangeText={handleDestinationText}
        onFocus={() => setActiveField("destination")}
        onClear={() => {
          setDestinationText("");
          onDestinationChange(null);
        }}
        onSelect={(place) => {
          setDestinationText(place.name);
          onDestinationChange(place);
          setActiveField(null);
        }}
        onRetry={destinationAutocomplete.retry}
      />

      {destination ? (
        <Text style={styles.selectedCaption} testID="publish-destination-coordinates">
          {formatCoordinates(destination)}
        </Text>
      ) : null}

      {distanceLabel ? (
        <View style={styles.distancePill} testID="publish-route-distance">
          <Text style={styles.distanceText}>Route distance · {distanceLabel}</Text>
        </View>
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
  selectedCaption: {
    fontSize: 12,
    color: colors.muted,
    marginTop: -spacing.sm,
  },
  swapRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  swapButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
  },
  swapDisabled: {
    opacity: 0.5,
  },
  swapPressed: {
    opacity: 0.8,
  },
  swapText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  distancePill: {
    alignSelf: "flex-start",
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  distanceText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
});
