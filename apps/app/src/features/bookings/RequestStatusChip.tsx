import type { JoinRequestStatus } from "@chalte/types";
import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

import { requestStatusLabel } from "./joinRequestCore";

const palettes: Record<JoinRequestStatus, { background: string; text: string }> = {
  pending: { background: colors.warningSoft, text: colors.warning },
  accepted: { background: colors.successSoft, text: colors.successText },
  rejected: { background: colors.errorSoft, text: colors.error },
  cancelled: { background: colors.accentSoft, text: colors.inkSoft },
};

export function RequestStatusChip({
  status,
  testID,
}: {
  status: JoinRequestStatus;
  testID?: string;
}) {
  const palette = palettes[status];
  const label = requestStatusLabel(status);
  return (
    <View
      testID={testID}
      style={[styles.chip, { backgroundColor: palette.background }]}
      accessibilityLabel={`Request status: ${label}`}
    >
      <Text style={[styles.text, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  text: {
    fontSize: 12,
    fontWeight: "800",
  },
});
