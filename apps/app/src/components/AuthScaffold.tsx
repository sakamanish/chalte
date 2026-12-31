import { Screen } from "@chalte/ui";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, radii, shadows, spacing, typography } from "@/theme";

import { BrandMark } from "./BrandMark";

interface AuthScaffoldProps {
  children: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  testID?: string;
  footer?: ReactNode;
}

export function AuthScaffold({
  children,
  onBack,
  backLabel = "Back",
  testID,
  footer,
}: AuthScaffoldProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 700;

  return (
    <Screen style={styles.screen} testID={testID}>
      <View pointerEvents="none" style={styles.backdrop}>
        <View style={styles.blobTop} />
        <View style={styles.blobBottom} />
        <View style={styles.routeLine} />
      </View>
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            role="main"
            contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.card, isWide && styles.cardWide]}>
              <View style={styles.topRow}>
                {onBack ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={backLabel}
                    onPress={onBack}
                    testID="back-button"
                    style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.backChevron}>‹</Text>
                    <Text style={styles.backText}>{backLabel}</Text>
                  </Pressable>
                ) : (
                  <View style={styles.backSpacer} />
                )}
                <BrandMark size={30} />
              </View>
              {children}
              {footer ? <View style={styles.footer}>{footer}</View> : null}
            </View>
            <Text style={styles.legal}>Share the ride. Split the cost. Travel India together.</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}

export function AuthHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.heading}>
      {eyebrow ? <Text style={typography.eyebrow}>{eyebrow}</Text> : null}
      <Text style={typography.title} role="heading" aria-level={1}>
        {title}
      </Text>
      {subtitle ? <Text style={typography.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
  },
  blobTop: {
    position: "absolute",
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: "rgba(23, 43, 77, 0.08)",
    top: -140,
    right: -110,
  },
  blobBottom: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(255, 107, 53, 0.12)",
    bottom: -130,
    left: -90,
  },
  routeLine: {
    position: "absolute",
    width: 520,
    height: 14,
    borderRadius: 7,
    backgroundColor: "rgba(23, 43, 77, 0.05)",
    top: "46%",
    left: "-20%",
    transform: [{ rotate: "-24deg" }],
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  scrollContentWide: {
    paddingVertical: spacing.xxl,
  },
  card: {
    width: "100%",
    maxWidth: 460,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.xl,
    ...shadows.card,
  },
  cardWide: {
    padding: spacing.xxl,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingRight: 10,
    marginLeft: -6,
    borderRadius: radii.pill,
  },
  backSpacer: {
    width: 8,
  },
  backChevron: {
    fontSize: 24,
    lineHeight: 24,
    color: colors.primaryText,
    fontWeight: "600",
    marginTop: -2,
  },
  backText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primaryText,
  },
  pressed: {
    opacity: 0.6,
  },
  heading: {
    gap: spacing.sm,
  },
  footer: {
    gap: spacing.md,
  },
  legal: {
    marginTop: spacing.xl,
    fontSize: 12,
    color: colors.muted,
    textAlign: "center",
    paddingHorizontal: spacing.xl,
  },
});
