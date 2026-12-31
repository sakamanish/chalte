import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

export function VerifiedBadge({ testID = "verified-badge" }: { testID?: string }) {
  return (
    <View testID={testID} style={styles.badge} accessibilityLabel="Verified member">
      <Text style={styles.text}>✓ Verified member</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderRadius: radii.pill,
    backgroundColor: colors.successSoft,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  text: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.successText,
  },
});
