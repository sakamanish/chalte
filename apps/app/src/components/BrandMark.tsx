import { Image, StyleSheet, Text, View } from "react-native";

import { colors } from "@/theme";

const LOGO = require("../../assets/logo.png");

interface BrandMarkProps {
  size?: number;
  showWordmark?: boolean;
  tone?: "dark" | "light";
}

export function BrandMark({ size = 40, showWordmark = true, tone = "dark" }: BrandMarkProps) {
  return (
    <View style={styles.row}>
      <Image
        source={LOGO}
        style={{ width: size, height: size, borderRadius: size * 0.3 }}
        resizeMode="cover"
      />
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
  wordmark: {
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.8,
  },
  wordmarkLight: {
    color: colors.white,
  },
});
