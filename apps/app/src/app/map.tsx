import type { PlaceLocation } from "@chalte/types";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useReducer, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { MapView } from "@/components/map";
import { useAuth } from "@/features/auth/AuthProvider";
import { PlaceSearchPanel } from "@/features/location/PlaceSearchPanel";
import { RouteCard } from "@/features/location/RouteCard";
import {
  selectionCoordinates,
  selectionFromParams,
  selectionMarkers,
  selectionReducer,
  type EndpointField,
} from "@/features/location/selectionCore";
import { ROUTES } from "@/lib/routes";
import { colors, radii, typography } from "@/theme";

const INDIA_CENTER = { latitude: 21.1458, longitude: 79.0882 };
const INDIA_ZOOM = 4;

export default function MapScreen() {
  const router = useRouter();
  const { status, profile, profileLoading } = useAuth();
  const params = useLocalSearchParams<{ origin?: string; destination?: string }>();
  const [selection, dispatch] = useReducer(
    selectionReducer,
    selectionFromParams(params.origin, params.destination),
  );
  const [activeField, setActiveField] = useState<EndpointField>("origin");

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

  const handleSwap = useCallback(() => {
    dispatch({ type: "swap" });
  }, []);

  if (status === "loading" || (status === "authenticated" && profileLoading && !profile)) {
    return (
      <View style={styles.loading} role="main">
        <ActivityIndicator color={colors.primaryText} accessibilityLabel="Loading" />
      </View>
    );
  }

  if (status !== "authenticated") {
    return <Redirect href={ROUTES.welcome} />;
  }

  if (!profile) {
    return <Redirect href={ROUTES.register} />;
  }

  const bothSelected = Boolean(selection.origin && selection.destination);

  return (
    <AuthScaffold onBack={() => router.replace(ROUTES.home)} backLabel="Home" testID="map-screen">
      <AuthHeading
        eyebrow="Plan your trip"
        title="Where are you headed?"
        subtitle="Pick a starting point and a destination. Both show on the map as A and B, and you can change or clear either one."
      />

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
          initialCenter={INDIA_CENTER}
          initialZoom={INDIA_ZOOM}
          markers={markers}
          fitCoordinates={fitCoordinates}
          connector={connector}
        />
      </View>

      <Text style={typography.caption} testID="location-summary">
        {bothSelected
          ? `Route preview: ${selection.origin?.name} (A) to ${selection.destination?.name} (B).`
          : selection.origin || selection.destination
            ? "One point selected. Add the other to see both on the map."
            : "No points selected yet. Search above to add A and B."}
      </Text>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  mapCard: {
    height: 340,
    borderRadius: radii.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  map: {
    flex: 1,
  },
});
