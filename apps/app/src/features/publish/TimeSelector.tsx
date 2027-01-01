import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

import { formatTime12h, partsToTime, timeToParts, type TimeParts } from "../rides/rideCore";

interface TimeSelectorProps {
  value: string;
  error?: string | null;
  onChange: (time: string) => void;
}

const DIAL_SIZE = 248;
const DIAL_CENTER = DIAL_SIZE / 2;
const DIAL_RADIUS = 92;
const ITEM_SIZE = 42;

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function dialPosition(index: number) {
  const angle = (index / 12) * 2 * Math.PI;
  return {
    left: DIAL_CENTER + DIAL_RADIUS * Math.sin(angle) - ITEM_SIZE / 2,
    top: DIAL_CENTER - DIAL_RADIUS * Math.cos(angle) - ITEM_SIZE / 2,
  };
}

/** Tappable clock-style time picker: hour dial, then minute dial, with AM/PM. */
export function TimeSelector({ value, error, onChange }: TimeSelectorProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"hour" | "minute">("hour");
  const [parts, setParts] = useState<TimeParts>(() => timeToParts(value));
  const hasError = Boolean(error);
  const display = formatTime12h(value);

  const openPicker = () => {
    setParts(timeToParts(value));
    setMode("hour");
    setOpen(true);
  };

  const apply = () => {
    onChange(partsToTime(parts));
    setOpen(false);
  };

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>Departure time</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          display ? `Departure time ${display}. Change time` : "Select departure time"
        }
        onPress={openPicker}
        style={({ pressed }) => [
          styles.field,
          hasError && styles.fieldError,
          pressed && styles.pressed,
        ]}
        testID="publish-departure-time"
      >
        <Text style={[styles.fieldText, !display && styles.placeholder]} testID="publish-departure-time-value">
          {display || "Select departure time"}
        </Text>
        <Text style={styles.fieldHintIcon}>▾</Text>
      </Pressable>
      {error ? (
        <Text style={styles.errorText} testID="publish-time-error">
          {error}
        </Text>
      ) : (
        <Text style={styles.hint}>24-hour clock, local time. Tap to pick on the clock.</Text>
      )}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityLabel="Close time picker"
            onPress={() => setOpen(false)}
          />
          <View style={styles.sheet} accessibilityViewIsModal testID="publish-time-modal">
            <Text style={styles.sheetTitle}>
              {mode === "hour" ? "Pick the hour" : "Pick the minutes"}
            </Text>
            <Text style={styles.sheetPreview} testID="publish-time-preview">
              {formatTime12h(partsToTime(parts))}
            </Text>

            <View style={styles.periodRow}>
              {(["AM", "PM"] as const).map((period) => {
                const selected = parts.period === period;
                return (
                  <Pressable
                    key={period}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setParts((current) => ({ ...current, period }))}
                    style={[styles.periodChip, selected && styles.periodChipSelected]}
                    testID={`publish-time-${period.toLowerCase()}`}
                  >
                    <Text style={[styles.periodText, selected && styles.periodTextSelected]}>
                      {period}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.dial}>
              {mode === "hour"
                ? HOURS.map((hour, index) => {
                    const selected = parts.hour12 === hour;
                    return (
                      <Pressable
                        key={hour}
                        accessibilityRole="button"
                        accessibilityLabel={`${hour} ${parts.period}`}
                        accessibilityState={{ selected }}
                        onPress={() => {
                          setParts((current) => ({ ...current, hour12: hour }));
                          setMode("minute");
                        }}
                        style={[
                          styles.dialItem,
                          dialPosition(index),
                          selected && styles.dialItemSelected,
                        ]}
                        testID={`publish-time-hour-${hour}`}
                      >
                        <Text style={[styles.dialText, selected && styles.dialTextSelected]}>
                          {hour}
                        </Text>
                      </Pressable>
                    );
                  })
                : MINUTES.map((minute, index) => {
                    const selected = parts.minute === minute;
                    return (
                      <Pressable
                        key={minute}
                        accessibilityRole="button"
                        accessibilityLabel={`${minute} minutes`}
                        accessibilityState={{ selected }}
                        onPress={() => setParts((current) => ({ ...current, minute }))}
                        style={[
                          styles.dialItem,
                          dialPosition(index),
                          selected && styles.dialItemSelected,
                        ]}
                        testID={`publish-time-minute-${minute}`}
                      >
                        <Text style={[styles.dialText, selected && styles.dialTextSelected]}>
                          {String(minute).padStart(2, "0")}
                        </Text>
                      </Pressable>
                    );
                  })}
              <View style={styles.dialCenterDot} />
            </View>

            <View style={styles.modeRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setMode(mode === "hour" ? "minute" : "hour")}
                style={styles.modeButton}
                testID="publish-time-switch"
              >
                <Text style={styles.modeText}>
                  {mode === "hour" ? "Choose minutes" : "Choose hour"}
                </Text>
              </Pressable>
            </View>

            <View style={styles.actionsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setOpen(false)}
                style={[styles.actionButton, styles.cancelButton]}
                testID="publish-time-cancel"
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={apply}
                style={[styles.actionButton, styles.doneButton]}
                testID="publish-time-done"
              >
                <Text style={styles.doneText}>Set time</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    color: colors.ink,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  fieldError: {
    borderColor: colors.error,
  },
  pressed: {
    opacity: 0.8,
  },
  fieldText: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.ink,
  },
  placeholder: {
    color: colors.muted,
    fontWeight: "400",
  },
  fieldHintIcon: {
    fontSize: 18,
  },
  hint: {
    fontSize: 12,
    color: colors.muted,
  },
  errorText: {
    fontSize: 12,
    color: colors.error,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(23, 43, 77, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  sheet: {
    width: "100%",
    maxWidth: 340,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.sm,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  sheetPreview: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.ink,
  },
  periodRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  periodChip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  periodChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceMuted,
  },
  periodText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  periodTextSelected: {
    color: colors.ink,
  },
  dial: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_SIZE / 2,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dialItem: {
    position: "absolute",
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    borderRadius: ITEM_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dialItemSelected: {
    backgroundColor: colors.primary,
  },
  dialText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.ink,
  },
  dialTextSelected: {
    color: colors.onPrimary,
  },
  dialCenterDot: {
    position: "absolute",
    left: DIAL_CENTER - 4,
    top: DIAL_CENTER - 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.borderStrong,
  },
  modeRow: {
    paddingTop: spacing.xs,
  },
  modeButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  modeText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    alignSelf: "stretch",
    marginTop: spacing.xs,
  },
  actionButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  doneButton: {
    backgroundColor: colors.primary,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  doneText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.onPrimary,
  },
});
