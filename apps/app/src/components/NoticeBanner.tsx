import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing } from "@/theme";

export type NoticeTone = "info" | "warning" | "error" | "success";

interface NoticeBannerProps {
  tone?: NoticeTone;
  title: string;
  message?: string;
  testID?: string;
}

const toneStyles: Record<
  NoticeTone,
  { background: string; border: string; badge: string; badgeText: string; title: string }
> = {
  info: {
    background: colors.primarySoft,
    border: "#FFD3BD",
    badge: colors.primary,
    badgeText: colors.onPrimary,
    title: colors.primaryText,
  },
  warning: {
    background: colors.warningSoft,
    border: "#EBD3A4",
    badge: colors.accent,
    badgeText: colors.white,
    title: colors.warning,
  },
  error: {
    background: colors.errorSoft,
    border: "#F0C4BF",
    badge: colors.error,
    badgeText: colors.white,
    title: colors.error,
  },
  success: {
    background: colors.successSoft,
    border: "#B8E3DB",
    badge: colors.successText,
    badgeText: colors.white,
    title: colors.successText,
  },
};

const glyphs: Record<NoticeTone, string> = {
  info: "i",
  warning: "!",
  error: "!",
  success: "✓",
};

export function NoticeBanner({ tone = "info", title, message, testID }: NoticeBannerProps) {
  const palette = toneStyles[tone];
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={[
        styles.container,
        { backgroundColor: palette.background, borderColor: palette.border },
      ]}
    >
      <View style={[styles.badge, { backgroundColor: palette.badge }]}>
        <Text style={[styles.badgeText, { color: palette.badgeText }]}>{glyphs[tone]}</Text>
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, { color: palette.title }]}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    gap: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.lg,
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: "800",
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
  message: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.inkSoft,
  },
});
