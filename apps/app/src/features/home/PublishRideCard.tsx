import { Pressable, StyleSheet, Text, View } from "react-native";

import { TabIcon } from "@/components/TabIcon";
import { colors, radii, shadows, spacing } from "@/theme";

interface PublishRideCardProps {
  onPress: () => void;
}

export function PublishRideCard({ onPress }: PublishRideCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Publish your ride"
      onPress={onPress}
      testID="publish-ride-card"
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.headerRow}>
        <View style={styles.iconBadge}>
          <TabIcon name="publish" color={colors.primary} size={22} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>Publish Your Ride</Text>
          <Text style={styles.body}>
            Driving to another city? Offer your empty seats and split the cost.
          </Text>
        </View>
      </View>
      <View style={styles.footerRow}>
        <Text style={styles.cta}>Publish a ride</Text>
        <Text style={styles.footnote}>Only approved drivers can publish rides.</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.accent,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.lg,
    ...shadows.card,
  },
  cardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.995 }],
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: "rgba(255, 107, 53, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.white,
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.accentSoft,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(232, 237, 242, 0.2)",
  },
  cta: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.primary,
  },
  footnote: {
    flex: 1,
    textAlign: "right",
    fontSize: 12,
    lineHeight: 16,
    color: colors.accentSoft,
  },
});
