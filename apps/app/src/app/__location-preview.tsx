import type { PlaceLocation } from "@chalte/types";
import { Redirect } from "expo-router";
import { useCallback, useMemo, useReducer, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { MapView } from "@/components/map";
import { PlaceSearchPanel } from "@/features/location/PlaceSearchPanel";
import { RouteCard } from "@/features/location/RouteCard";
import {
  EMPTY_SELECTION,
  selectionCoordinates,
  selectionMarkers,
  selectionReducer,
  type EndpointField,
} from "@/features/location/selectionCore";
import { ROUTES } from "@/lib/routes";
import { colors, radii, spacing } from "@/theme";

// Development-only preview of the location selection screen without the
// session gate, so the UI can be checked in a browser. Production builds
// redirect away.
const SAMPLE_ORIGIN: PlaceLocation = {
  id: "sample:origin",
  name: "Shivajinagar, Pune",
  address: "Shivajinagar, Pune, Maharashtra, India",
  latitude: 18.5308,
  longitude: 73.8475,
  source: "search",
};

const SAMPLE_DESTINATION: PlaceLocation = {
  id: "sample:destination",
  name: "Mumbai Central",
  address: "Mumbai Central, Mumbai, Maharashtra, India",
  latitude: 18.9696,
  longitude: 72.8194,
  source: "search",
};

export default function LocationPreviewScreen() {
  const [selection, dispatch] = useReducer(selectionReducer, EMPTY_SELECTION);
  const [activeField, setActiveField] = useState<EndpointField>("origin");
  const [samplesLoaded, setSamplesLoaded] = useState(false);

  const markers = useMemo(() => selectionMarkers(selection), [selection]);
  const fitCoordinates = useMemo(() => selectionCoordinates(selection), [selection]);
  const connector = useMemo(() => {
    if (!selection.origin || !selection.destination) return undefined;
    return selectionCoordinates(selection);
  }, [selection]);

  const activePlace = activeField === "origin" ? selection.origin : selection.destination;

  const handleSelect = useCallback(
    (place: PlaceLocation) => {
      dispatch({ type: "select", field: activeField, place });
      if (activeField === "origin") setActiveField("destination");
    },
    [activeField],
  );
  const handleClear = useCallback((field: EndpointField) => {
    dispatch({ type: "clear", field });
    setActiveField(field);
  }, []);
  const handleSwap = useCallback(() => dispatch({ type: "swap" }), []);

  if (!__DEV__) {
    return <Redirect href={ROUTES.root} />;
  }

  return (
    <AuthScaffold testID="map-screen">
      <AuthHeading
        eyebrow="Plan your trip"
        title="Where are you headed?"
        subtitle="Pick a starting point and a destination. Both show on the map as A and B, and you can change or clear either one."
      />
      <Pressable
        onPress={() => {
          dispatch({ type: "select", field: "origin", place: SAMPLE_ORIGIN });
          dispatch({ type: "select", field: "destination", place: SAMPLE_DESTINATION });
          setSamplesLoaded(true);
        }}
        style={styles.sampleButton}
        testID="load-samples"
      >
        <Text style={styles.sampleText}>
          {samplesLoaded ? "Sample points loaded" : "Load sample points (dev preview)"}
        </Text>
      </Pressable>
      <RouteCard
        selection={selection}
        activeField={activeField}
        onActivate={setActiveField}
        onClear={handleClear}
        onSwap={handleSwap}
        testID="route-card"
      />
      <PlaceSearchPanel
        key={activeField}
        field={activeField}
        selectedPlace={activePlace}
        onSelect={handleSelect}
        testID="place-search"
      />
      <View style={styles.mapCard}>
        <MapView
          testID="location-map"
          style={styles.map}
          markers={markers}
          fitCoordinates={fitCoordinates}
          connector={connector}
        />
      </View>
      <Text style={styles.summary} testID="location-summary">
        {selection.origin && selection.destination
          ? `Route preview: ${selection.origin.name} (A) to ${selection.destination.name} (B).`
          : selection.origin || selection.destination
            ? "One point selected. Add the other to see both on the map."
            : "No points selected yet. Search above to add A and B."}
      </Text>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  sampleButton: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  sampleText: { color: colors.ink, fontWeight: "600" },
  mapCard: {
    height: 340,
    borderRadius: radii.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    marginTop: spacing.md,
  },
  map: { flex: 1 },
  summary: { marginTop: spacing.md, color: colors.muted },
});
