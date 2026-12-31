import { Redirect } from "expo-router";

import { ROUTES } from "@/lib/routes";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { useAuth } from "@/features/auth/AuthProvider";
import { colors, spacing, typography } from "@/theme";

export default function IndexGate() {
  const { status, profile, profileLoading, profileError, refreshProfile, signOut } = useAuth();

  if (status === "loading" || (status === "authenticated" && profileLoading)) {
    return (
      <View style={styles.centered} testID="auth-loading" role="main">
        <BrandMark size={44} />
        <ActivityIndicator
          color={colors.primaryText}
          style={styles.spinner}
          accessibilityLabel="Loading"
        />
        <Text style={typography.body}>Checking your session…</Text>
      </View>
    );
  }

  if (status === "authenticated") {
    if (profileError) {
      return (
        <View style={styles.centered}>
          <View style={styles.errorCard}>
            <NoticeBanner tone="error" title="Couldn't load your profile" message={profileError} />
            <Button label="Try again" onPress={() => void refreshProfile()} />
            <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
          </View>
        </View>
      );
    }
    if (profile?.isActive === false) {
      return (
        <View style={styles.centered}>
          <View style={styles.errorCard}>
            <NoticeBanner
              tone="warning"
              title="Account paused"
              message="Your Chalte account is not active right now. Contact support if you think this is a mistake."
            />
            <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
          </View>
        </View>
      );
    }
    return <Redirect href={profile ? ROUTES.home : ROUTES.register} />;
  }

  return <Redirect href={ROUTES.welcome} />;
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
    padding: spacing.xl,
    gap: spacing.md,
  },
  spinner: {
    marginTop: spacing.sm,
  },
  errorCard: {
    width: "100%",
    maxWidth: 420,
    gap: spacing.md,
  },
});
