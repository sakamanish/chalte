import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing, typography } from "@/theme";

export function UpcomingRidesCard() {
  return (
    <View style={styles.card} testID="upcoming-rides-empty">
      <View
        style={styles.routeArt}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.stopOrigin} />
        <View style={styles.routeLine} />
        <View style={styles.stopDestination} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>No upcoming rides yet</Text>
        <Text style={styles.body}>
          When you book a seat or host a ride, your next trip will show up here with your ride host,
          vehicle and departure details.
        </Text>
      </View>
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
    gap: spacing.md,
  },
  routeArt: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  stopOrigin: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  routeLine: {
    flex: 1,
    height: 0,
    borderTopWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
  },
  stopDestination: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  copy: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  body: {
    ...typography.caption,
  },
});
