import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

export type StatusTone = "pending" | "approved" | "rejected" | "suspended";

const toneStyles: Record<StatusTone, { background: string; text: string; label: string }> = {
  pending: {
    background: colors.warningSoft,
    text: colors.warning,
    label: "Pending review",
  },
  approved: {
    background: colors.successSoft,
    text: colors.successText,
    label: "Approved",
  },
  rejected: {
    background: colors.errorSoft,
    text: colors.error,
    label: "Rejected",
  },
  suspended: {
    background: colors.errorSoft,
    text: colors.error,
    label: "Suspended",
  },
};

export function StatusChip({ tone, testID }: { tone: StatusTone; testID?: string }) {
  const palette = toneStyles[tone];
  return (
    <View
      testID={testID}
      style={[styles.chip, { backgroundColor: palette.background }]}
      accessibilityLabel={`Status: ${palette.label}`}
    >
      <Text style={[styles.text, { color: palette.text }]}>{palette.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  text: {
    fontSize: 13,
    fontWeight: "800",
  },
});
