import { Linking, Pressable, StyleSheet, Text } from "react-native";

import { MAP_ATTRIBUTION, MAP_COPYRIGHT_URL } from "@/features/map/mapConfig";
import { colors, radii, spacing } from "@/theme";

interface MapAttributionProps {
  testID?: string;
}

export function MapAttribution({ testID }: MapAttributionProps) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${MAP_ATTRIBUTION}. Open data copyright page.`}
      onPress={() => {
        void Linking.openURL(MAP_COPYRIGHT_URL);
      }}
      style={styles.badge}
      testID={testID}
    >
      <Text style={styles.text}>{MAP_ATTRIBUTION}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    right: spacing.sm,
    bottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  text: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.inkSoft,
  },
});
