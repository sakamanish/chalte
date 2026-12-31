import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

interface OtpInputProps {
  value: string;
  onChangeText: (next: string) => void;
  length?: number;
  error?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  testID?: string;
}

export function OtpInput({
  value,
  onChangeText,
  length = 6,
  error = false,
  disabled = false,
  autoFocus = false,
  testID,
}: OtpInputProps) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const digits = Array.from({ length }, (_, index) => value[index] ?? "");
  const activeIndex = Math.min(value.length, length - 1);

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessibilityRole="none"
      style={styles.row}
      testID={testID}
    >
      {digits.map((digit, index) => {
        const isActive = focused && index === activeIndex && !disabled;
        return (
          <View
            key={index}
            style={[
              styles.box,
              digit && styles.boxFilled,
              isActive && styles.boxActive,
              error && styles.boxError,
              disabled && styles.boxDisabled,
            ]}
          >
            <Text style={styles.digit}>{digit}</Text>
          </View>
        );
      })}
      <TextInput
        ref={inputRef}
        accessibilityLabel="6-digit OTP"
        value={value}
        onChangeText={(next) => onChangeText(next.replace(/\D/g, "").slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus={autoFocus}
        editable={!disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.hiddenInput}
        caretHidden
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  box: {
    flex: 1,
    maxWidth: 56,
    aspectRatio: 0.86,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  boxFilled: {
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted,
  },
  boxActive: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    borderWidth: 2,
  },
  boxError: {
    borderColor: colors.error,
    backgroundColor: colors.errorSoft,
  },
  boxDisabled: {
    opacity: 0.5,
  },
  digit: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.ink,
  },
  hiddenInput: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    color: "transparent",
    caretHidden: true,
    outlineStyle: "none",
  } as object,
});
