import type { PlaceLocation } from "@chalte/types";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { NoticeBanner } from "@/components/NoticeBanner";
import { colors, radii, spacing } from "@/theme";

import type { AutocompleteState } from "./autocompleteCore";
import type { EndpointField } from "./selectionCore";

interface SuggestionListProps {
  field: EndpointField;
  query: string;
  state: AutocompleteState;
  onSelect: (place: PlaceLocation) => void;
  onRetry: () => void;
  testID?: string;
}

const SKELETON_ROWS = [0, 1, 2];

const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";
const OSM_ATTRIBUTION = "© OpenStreetMap contributors";

/** OpenStreetMap attribution required wherever search results appear. */
function SearchAttribution({ testID }: { testID: string }) {
  return (
    <Text style={styles.attribution} testID={testID}>
      <Text
        style={styles.attributionLink}
        accessibilityRole="link"
        onPress={() => {
          void Linking.openURL(OSM_COPYRIGHT_URL);
        }}
      >
        {OSM_ATTRIBUTION}
      </Text>
    </Text>
  );
}

/**
 * Suggestion panel rendered directly under the active Home search field:
 * loading rows while searching, tappable results, or a clear empty/error state.
 */
export function SuggestionList({
  field,
  query,
  state,
  onSelect,
  onRetry,
  testID = "suggestions",
}: SuggestionListProps) {
  const trimmed = query.trim();

  if (state.status === "waiting" || state.status === "loading") {
    const loading = state.status === "loading";
    return (
      <View
        style={styles.panel}
        testID={`${testID}-loading`}
        accessibilityLiveRegion="polite"
        aria-busy
      >
        <View style={styles.loadingHeader}>
          <ActivityIndicator size="small" color={colors.primaryText} accessibilityLabel="Searching places" />
          <Text style={styles.statusText}>{loading ? "Searching places…" : "Type a moment to search…"}</Text>
        </View>
        {loading
          ? SKELETON_ROWS.map((row) => (
              <View key={row} style={styles.skeletonRow}>
                <View style={styles.skeletonTitle} />
                <View style={styles.skeletonSubtitle} />
              </View>
            ))
          : null}
        <SearchAttribution testID={`${testID}-attribution`} />
      </View>
    );
  }

  if (state.status === "too_short") {
    return (
      <View style={styles.panel} testID={`${testID}-hint`}>
        <Text style={styles.statusText}>
          Keep typing — suggestions appear after 3 characters.
        </Text>
      </View>
    );
  }

  if (state.status === "error") {
    return (
      <View style={styles.panel} testID={`${testID}-error`}>
        <NoticeBanner
          tone="error"
          title="Couldn't search places"
          message={state.errorMessage ?? "Check your connection and try again."}
        />
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={styles.retryButton}
          testID={`${testID}-retry`}
        >
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
        <SearchAttribution testID={`${testID}-attribution`} />
      </View>
    );
  }

  if (state.status === "empty") {
    return (
      <View style={styles.panel} testID={`${testID}-empty`}>
        <Text style={styles.statusText}>
          No places match “{trimmed}”. Check the spelling or try a nearby town.
        </Text>
        <SearchAttribution testID={`${testID}-attribution`} />
      </View>
    );
  }

  if (state.status === "results") {
    return (
      <View style={styles.panel} testID={`${testID}-results`} accessibilityLiveRegion="polite">
        <Text style={styles.panelLabel}>
          {field === "origin" ? "Starting points" : "Destinations"}
        </Text>
        {state.results.map((place, index) => (
          <Pressable
            key={place.id}
            accessibilityRole="button"
            accessibilityLabel={place.name}
            onPress={() => onSelect(place)}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            testID={`${testID}-option-${index}`}
          >
            <View style={styles.dot} />
            <View style={styles.rowCopy}>
              <Text style={styles.rowName} numberOfLines={1}>
                {place.name}
              </Text>
              <Text style={styles.rowAddress} numberOfLines={2}>
                {place.address}
              </Text>
            </View>
          </Pressable>
        ))}
        <SearchAttribution testID={`${testID}-attribution`} />
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  panel: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: spacing.xs,
  },
  panelLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: colors.muted,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
  },
  loadingHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  statusText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  skeletonRow: {
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceMuted,
  },
  skeletonTitle: {
    height: 13,
    width: "55%",
    borderRadius: radii.sm,
    backgroundColor: colors.border,
  },
  skeletonSubtitle: {
    height: 11,
    width: "80%",
    borderRadius: radii.sm,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
  },
  rowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  rowAddress: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  retryButton: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  retryText: {
    color: colors.ink,
    fontWeight: "700",
  },
  attribution: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.muted,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
  },
  attributionLink: {
    textDecorationLine: "underline",
  },
});
