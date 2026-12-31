import type { Gender } from "@chalte/validation";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing, typography } from "@/theme";

const genderOptions: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

interface GenderSelectorProps {
  value: Gender | null;
  onChange: (next: Gender | null) => void;
  disabled?: boolean;
  error?: string | null;
  /** When true, tapping the selected option clears it. */
  allowClear?: boolean;
  testIDPrefix?: string;
}

export function GenderSelector({
  value,
  onChange,
  disabled = false,
  error,
  allowClear = false,
  testIDPrefix = "gender",
}: GenderSelectorProps) {
  return (
    <View style={styles.block}>
      <Text style={styles.label}>
        Gender{allowClear ? <Text style={styles.optional}> (optional)</Text> : null}
      </Text>
      <View style={styles.row} role="radiogroup">
        {genderOptions.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              role="radio"
              aria-checked={selected}
              aria-label={option.label}
              testID={`${testIDPrefix}-${option.value}`}
              disabled={disabled}
              onPress={() => onChange(selected && allowClear ? null : option.value)}
              style={[styles.option, selected && styles.optionSelected]}
            >
              <View style={[styles.radio, selected && styles.radioSelected]}>
                {selected ? <View style={styles.radioDot} /> : null}
              </View>
              <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text style={styles.errorText} testID={`${testIDPrefix}-error`}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 6,
  },
  label: typography.label,
  optional: {
    fontWeight: "500",
    color: colors.muted,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  option: {
    flex: 1,
    minWidth: 96,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    borderColor: colors.primaryText,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primaryText,
  },
  optionText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  optionTextSelected: {
    color: colors.ink,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.error,
  },
});
