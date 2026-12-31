import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

import { PUBLISH_STEPS } from "../rides/rideCore";

interface StepIndicatorProps {
  current: number;
}

export function StepIndicator({ current }: StepIndicatorProps) {
  const active = PUBLISH_STEPS[current];
  return (
    <View style={styles.wrapper} testID="publish-step-indicator">
      <View style={styles.dotsRow}>
        {PUBLISH_STEPS.map((step, index) => {
          const done = index < current;
          const isCurrent = index === current;
          return (
            <View
              key={step.key}
              style={[styles.dot, done && styles.dotDone, isCurrent && styles.dotCurrent]}
            >
              <Text style={[styles.dotText, (done || isCurrent) && styles.dotTextActive]}>
                {index + 1}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.labelsRow}>
        <Text style={styles.stepCount} testID="publish-step-count">
          Step {current + 1} of {PUBLISH_STEPS.length}
        </Text>
        <Text style={styles.stepTitle}>{active.title}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  dot: {
    flex: 1,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
  },
  dotDone: {
    backgroundColor: colors.primary,
    opacity: 0.55,
  },
  dotCurrent: {
    backgroundColor: colors.primary,
  },
  dotText: {
    display: "none",
  },
  dotTextActive: {
    display: "none",
  },
  labelsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: spacing.sm,
  },
  stepCount: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
});
