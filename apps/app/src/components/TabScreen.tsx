import { Screen } from "@chalte/ui";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, spacing, typography } from "@/theme";

interface TabScreenProps {
  children: ReactNode;
  testID?: string;
}

export function TabScreen({ children, testID }: TabScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 700;

  return (
    <Screen style={styles.screen} testID={testID}>
      <View pointerEvents="none" style={styles.backdrop}>
        <View style={styles.blobTop} />
        <View style={styles.blobBottom} />
      </View>
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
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
            <View style={[styles.content, isWide && styles.contentWide]}>{children}</View>
            <Text style={styles.legal}>Share the ride. Split the cost. Travel India together.</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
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
    top: -140,
    right: -120,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: colors.primarySoft,
    opacity: 0.7,
  },
  blobBottom: {
    position: "absolute",
    bottom: -160,
    left: -140,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: colors.accentSoft,
    opacity: 0.55,
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },
  scrollContentWide: {
    paddingTop: spacing.xxl,
  },
  content: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    gap: spacing.xl,
  },
  contentWide: {
    maxWidth: 760,
  },
  legal: {
    ...typography.caption,
    textAlign: "center",
    marginTop: -4,
  },
});
