import type { RideStatus } from "@chalte/types";
import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

import { rideStatusLabel } from "./rideLifecycle";

const palettes: Record<RideStatus, { background: string; text: string }> = {
  published: { background: colors.primarySoft, text: colors.primaryText },
  in_progress: { background: colors.warningSoft, text: colors.warning },
  completed: { background: colors.successSoft, text: colors.successText },
  cancelled: { background: colors.errorSoft, text: colors.error },
};

export function RideStatusChip({ status, testID }: { status: RideStatus; testID?: string }) {
  const palette = palettes[status];
  const label = rideStatusLabel(status);
  return (
    <View
      testID={testID}
      style={[styles.chip, { backgroundColor: palette.background }]}
      accessibilityLabel={`Ride status: ${label}`}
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
