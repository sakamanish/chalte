import type { LocationSelection, PlaceLocation } from "@chalte/types";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, shadows, spacing } from "@/theme";

import { endpointLabel, type EndpointField } from "./selectionCore";

interface RouteCardProps {
  selection: LocationSelection;
  activeField: EndpointField | null;
  onActivate: (field: EndpointField) => void;
  onClear: (field: EndpointField) => void;
  onSwap: () => void;
  testID?: string;
}

interface EndpointRowProps {
  field: EndpointField;
  place: PlaceLocation | null;
  active: boolean;
  onActivate: (field: EndpointField) => void;
  onClear: (field: EndpointField) => void;
  testID?: string;
}

function EndpointRow({ field, place, active, onActivate, onClear, testID }: EndpointRowProps) {
  const label = endpointLabel(field);
  const isOrigin = field === "origin";
  const placeholder = isOrigin ? "Add starting point" : "Add destination";

  return (
    <View style={[styles.row, active && styles.rowActive]}>
      <Pressable
        testID={testID ? `${testID}-${field}` : undefined}
        accessibilityRole="button"
        accessibilityLabel={
          place ? `${label}: ${place.name}. Tap to change.` : `${label}: ${placeholder}. Tap to search.`
        }
        accessibilityState={{ selected: active }}
        onPress={() => onActivate(field)}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
      >
        <View style={[styles.badge, isOrigin ? styles.badgeOrigin : styles.badgeDestination]}>
          <Text style={[styles.badgeText, isOrigin ? styles.badgeTextOrigin : styles.badgeTextDestination]}>
            {isOrigin ? "A" : "B"}
          </Text>
        </View>
        <View style={styles.rowCopy}>
          <Text style={styles.rowLabel}>{label}</Text>
          {place ? (
            <>
              <Text style={styles.placeName} numberOfLines={1} testID={testID ? `${testID}-${field}-name` : undefined}>
                {place.name}
              </Text>
              <Text style={styles.placeAddress} numberOfLines={2}>
                {place.address}
              </Text>
            </>
          ) : (
            <Text style={styles.placeholder} testID={testID ? `${testID}-${field}-name` : undefined}>
              {placeholder}
            </Text>
          )}
        </View>
      </Pressable>
      {place ? (
        <Pressable
          testID={testID ? `${testID}-${field}-clear` : undefined}
          accessibilityRole="button"
          accessibilityLabel={`Clear ${isOrigin ? "starting point" : "destination"}`}
          onPress={() => onClear(field)}
          hitSlop={8}
          style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}
        >
          <Text style={styles.clearGlyph} allowFontScaling={false}>
            ×
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function RouteCard({
  selection,
  activeField,
  onActivate,
  onClear,
  onSwap,
  testID = "route-card",
}: RouteCardProps) {
  const canSwap = Boolean(selection.origin || selection.destination);

  return (
    <View style={styles.card} testID={testID}>
      <View style={styles.rows}>
        <EndpointRow
          field="origin"
          place={selection.origin}
          active={activeField === "origin"}
          onActivate={onActivate}
          onClear={onClear}
          testID={testID}
        />
        <View style={styles.divider} />
        <EndpointRow
          field="destination"
          place={selection.destination}
          active={activeField === "destination"}
          onActivate={onActivate}
          onClear={onClear}
          testID={testID}
        />
      </View>
      <Pressable
        testID={`${testID}-swap`}
        accessibilityRole="button"
        accessibilityLabel="Swap origin and destination"
        accessibilityState={{ disabled: !canSwap }}
        disabled={!canSwap}
        onPress={onSwap}
        style={({ pressed }) => [
          styles.swapButton,
          !canSwap && styles.disabled,
          pressed && canSwap && styles.pressed,
        ]}
      >
        <Text style={styles.swapGlyph} allowFontScaling={false}>
          ⇅
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.card,
  },
  rows: {
    flex: 1,
    gap: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: colors.surface,
  },
  rowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceMuted,
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 58,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  badge: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.surface,
  },
  badgeOrigin: {
    backgroundColor: colors.primary,
  },
  badgeDestination: {
    backgroundColor: colors.ink,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: "800",
  },
  badgeTextOrigin: {
    color: colors.onPrimary,
  },
  badgeTextDestination: {
    color: colors.white,
  },
  rowCopy: {
    flex: 1,
    gap: 1,
  },
  rowLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.muted,
  },
  placeName: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.ink,
  },
  placeAddress: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  placeholder: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.inkSoft,
  },
  clearButton: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.xs,
  },
  clearGlyph: {
    fontSize: 24,
    lineHeight: 26,
    color: colors.inkSoft,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: spacing.xxl + spacing.sm,
    marginRight: spacing.lg,
  },
  swapButton: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
  swapGlyph: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.ink,
  },
  pressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.4,
  },
});
