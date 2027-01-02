import type { PlaceLocation } from "@chalte/types";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { TextField } from "@/components/TextField";
import { colors, radii, spacing, typography } from "@/theme";

import { DeviceLocationError, getCurrentPlace } from "./currentLocation";
import { GeocodingError, getGeocodingProvider, type GeocodingProvider } from "./geocoding";
import { MAX_SEARCH_QUERY_LENGTH, MIN_SEARCH_QUERY_LENGTH, validateSearchQuery } from "./geocodingCore";
import type { EndpointField } from "./selectionCore";

type SearchStatus = "idle" | "loading" | "success" | "error";
type GpsStatus = "idle" | "locating" | "error";

interface PlaceSearchPanelProps {
  field: EndpointField;
  selectedPlace: PlaceLocation | null;
  onSelect: (place: PlaceLocation) => void;
  testID?: string;
}

const SKELETON_ROWS = [0, 1, 2];

export function PlaceSearchPanel({
  field,
  selectedPlace,
  onSelect,
  testID = "place-search",
}: PlaceSearchPanelProps) {
  const [provider] = useState<GeocodingProvider>(() => getGeocodingProvider());
  const [query, setQuery] = useState("");
  const [queryError, setQueryError] = useState<string | null>(null);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [results, setResults] = useState<PlaceLocation[]>([]);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("idle");
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const searchUnavailable = provider.id === "unavailable";
  const fieldTitle = field === "origin" ? "a starting point" : "a destination";

  async function runCurrentLocation() {
    if (gpsStatus === "locating") return;
    setGpsStatus("locating");
    setGpsMessage(null);
    try {
      const place = await getCurrentPlace();
      onSelect(place);
      setGpsStatus("idle");
    } catch (error) {
      setGpsMessage(
        error instanceof DeviceLocationError
          ? error.message
          : "Couldn't get your location. Make sure location services are on and try again.",
      );
      setGpsStatus("error");
    }
  }

  async function submit() {
    if (searchUnavailable) return;
    const validation = validateSearchQuery(query);
    if (!validation.ok) {
      setQueryError(
        validation.reason === "too_short"
          ? `Type at least ${MIN_SEARCH_QUERY_LENGTH} characters to search.`
          : `Keep the search under ${MAX_SEARCH_QUERY_LENGTH} characters.`,
      );
      return;
    }
    setQueryError(null);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("loading");
    setErrorMessage(null);
    setResults([]);

    try {
      const found = await provider.search(validation.query, controller.signal);
      if (controller.signal.aborted) return;
      setResults(found);
      setSearchedQuery(validation.query);
      setStatus("success");
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof Error && error.name === "AbortError") return;
      setErrorMessage(
        error instanceof GeocodingError
          ? error.message
          : "Couldn't search for places right now. Check your connection and try again.",
      );
      setStatus("error");
    }
  }

  return (
    <View style={styles.panel} testID={testID}>
      <Text style={styles.heading} testID={`${testID}-heading`}>
        {field === "origin" ? "Find a starting point" : "Find a destination"}
      </Text>

      {searchUnavailable ? (
        <NoticeBanner
          tone="warning"
          title="Location search is off in this build"
          message="Place search needs a geocoding provider. Add one to the app configuration, or pick locations on a development build."
          testID={`${testID}-unavailable`}
        />
      ) : (
        <>
          <TextField
            testID={`${testID}-input`}
            label={`Search for ${fieldTitle}`}
            placeholder="City, area or landmark"
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              if (queryError) setQueryError(null);
            }}
            error={queryError}
            hint={
              provider.supportsAutocomplete
                ? undefined
                : `Type at least ${MIN_SEARCH_QUERY_LENGTH} characters, then press Search.`
            }
            editable={status !== "loading"}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="words"
            maxLength={MAX_SEARCH_QUERY_LENGTH}
            onSubmitEditing={() => {
              void submit();
            }}
          />
          <Button
            testID={`${testID}-submit`}
            label={status === "loading" ? "Searching…" : "Search"}
            onPress={() => {
              void submit();
            }}
            loading={status === "loading"}
            disabled={searchUnavailable}
          />

          {field === "origin" && !searchUnavailable ? (
            <View>
              <Button
                testID={`${testID}-gps`}
                label={gpsStatus === "locating" ? "Finding you…" : "Use my current location"}
                variant="secondary"
                onPress={() => {
                  void runCurrentLocation();
                }}
                loading={gpsStatus === "locating"}
                disabled={searchUnavailable}
              />
              {gpsStatus === "error" && gpsMessage ? (
                <View testID={`${testID}-gps-error`}>
                  <NoticeBanner
                    tone="warning"
                    title="Couldn't use your location"
                    message={gpsMessage}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.results} accessibilityLiveRegion="polite">
            {status === "loading" ? (
              <View testID={`${testID}-loading`} accessibilityLabel="Searching for places">
                <View style={styles.skeletonRow}>
                  <View style={styles.skeletonTitle} />
                  <View style={styles.skeletonLine} />
                </View>
                {SKELETON_ROWS.slice(1).map((row) => (
                  <View key={row} style={styles.skeletonRow}>
                    <View style={styles.skeletonTitleShort} />
                    <View style={styles.skeletonLine} />
                  </View>
                ))}
                <View style={styles.searchingRow}>
                  <ActivityIndicator size="small" color={colors.primaryText} />
                  <Text style={typography.caption}>Searching OpenStreetMap…</Text>
                </View>
              </View>
            ) : null}

            {status === "error" && errorMessage ? (
              <View style={styles.errorBlock} testID={`${testID}-error`}>
                <NoticeBanner tone="error" title="Couldn't search places" message={errorMessage} />
                <Button
                  testID={`${testID}-retry`}
                  label="Try again"
                  variant="secondary"
                  onPress={() => {
                    void submit();
                  }}
                />
              </View>
            ) : null}

            {status === "success" && results.length === 0 ? (
              <NoticeBanner
                testID={`${testID}-empty`}
                tone="info"
                title={`No places found for “${searchedQuery}”`}
                message="Try a landmark, area or city name, or add the state, for example “Shivajinagar, Pune”."
              />
            ) : null}

            {status === "success" && results.length > 0 ? (
              <View style={styles.list} testID={`${testID}-results`}>
                {results.map((place, index) => {
                  const selected = selectedPlace?.id === place.id;
                  return (
                    <Pressable
                      key={place.id}
                      testID={`${testID}-result-${index}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${place.name}. ${place.address}`}
                      accessibilityState={{ selected }}
                      onPress={() => onSelect(place)}
                      style={({ pressed }) => [
                        styles.resultRow,
                        selected && styles.resultRowSelected,
                        pressed && styles.resultRowPressed,
                      ]}
                    >
                      <View style={[styles.resultDot, selected && styles.resultDotSelected]} />
                      <View style={styles.resultCopy}>
                        <Text style={styles.resultName} numberOfLines={1}>
                          {place.name}
                        </Text>
                        <Text style={styles.resultAddress} numberOfLines={2}>
                          {place.address}
                        </Text>
                      </View>
                      {selected ? (
                        <Text style={styles.resultCheck} accessibilityLabel="Selected">
                          ✓
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          <Text style={styles.attribution} testID={`${testID}-attribution`}>
            {provider.attribution}
            {provider.developmentOnly
              ? " · development-only search (public OSM service, 1 request per second). Not for production use."
              : ""}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  heading: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  results: {
    gap: spacing.sm,
  },
  list: {
    gap: spacing.sm,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  resultRowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  resultRowPressed: {
    opacity: 0.8,
  },
  resultDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.borderStrong,
  },
  resultDotSelected: {
    backgroundColor: colors.primary,
  },
  resultCopy: {
    flex: 1,
    gap: 2,
  },
  resultName: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  resultAddress: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  resultCheck: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.primaryText,
  },
  errorBlock: {
    gap: spacing.sm,
  },
  skeletonRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    marginBottom: spacing.sm,
  },
  skeletonTitle: {
    height: 14,
    width: "55%",
    borderRadius: radii.sm,
    backgroundColor: colors.border,
  },
  skeletonTitleShort: {
    height: 14,
    width: "40%",
    borderRadius: radii.sm,
    backgroundColor: colors.border,
  },
  skeletonLine: {
    height: 11,
    width: "85%",
    borderRadius: radii.sm,
    backgroundColor: colors.border,
  },
  searchingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  attribution: {
    ...typography.caption,
    fontSize: 12,
    lineHeight: 17,
  },
});
