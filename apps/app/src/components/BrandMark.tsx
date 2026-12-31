import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/theme";

interface BrandMarkProps {
  size?: number;
  showWordmark?: boolean;
  tone?: "dark" | "light";
}

export function BrandMark({ size = 40, showWordmark = true, tone = "dark" }: BrandMarkProps) {
  const dot = Math.max(6, Math.round(size * 0.2));
  const road = Math.max(3, Math.round(size * 0.09));

  return (
    <View style={styles.row}>
      <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.3 }]}>
        <View
          style={[
            styles.road,
            {
              width: size * 0.5,
              height: road,
              borderRadius: road,
            },
          ]}
        />
        <View
          style={[
            styles.dot,
            {
              width: dot,
              height: dot,
              borderRadius: dot,
              left: size * 0.16,
              top: size * 0.2,
            },
          ]}
        />
        <View
          style={[
            styles.dot,
            styles.dotAccent,
            {
              width: dot,
              height: dot,
              borderRadius: dot,
              right: size * 0.16,
              bottom: size * 0.2,
            },
          ]}
        />
      </View>
      {showWordmark ? (
        <Text
          style={[
            styles.wordmark,
            { fontSize: size * 0.58 },
            tone === "light" && styles.wordmarkLight,
          ]}
        >
          chalte
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  mark: {
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  road: {
    backgroundColor: "rgba(255,255,255,0.9)",
    transform: [{ rotate: "-38deg" }],
  },
  dot: {
    position: "absolute",
    backgroundColor: colors.white,
  },
  dotAccent: {
    backgroundColor: colors.accent,
  },
  wordmark: {
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.8,
  },
  wordmarkLight: {
    color: colors.white,
  },
});
