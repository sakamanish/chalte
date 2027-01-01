import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, spacing } from "@/theme";

import { isValidStars, starLabel } from "./trustCore";

const STARS = [1, 2, 3, 4, 5];

export function StarRatingInput({
  value,
  onChange,
  disabled = false,
  label = "Rating",
  testIDPrefix = "star",
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  label?: string;
  testIDPrefix?: string;
}) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {STARS.map((star) => {
          const selected = isValidStars(value) && star <= value;
          return (
            <Pressable
              key={star}
              testID={`${testIDPrefix}-${star}`}
              accessibilityRole="radio"
              accessibilityLabel={starLabel(star)}
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              hitSlop={6}
              onPress={() => onChange(star)}
              style={({ pressed }) => [styles.starButton, pressed && !disabled && styles.pressed]}
            >
              <Text style={[styles.star, selected && styles.starSelected]}>
                {selected ? "★" : "☆"}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  starButton: {
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  pressed: {
    opacity: 0.7,
  },
  star: {
    fontSize: 30,
    lineHeight: 34,
    color: colors.borderStrong,
  },
  starSelected: {
    color: colors.primary,
  },
});
