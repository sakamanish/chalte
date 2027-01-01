import { useRouter } from "expo-router";

import { ROUTES } from "@/lib/routes";
import { isDevLoginEnabled } from "@/lib/devLogin";
import { StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { isFirebaseConfigured } from "@/features/auth/authService";
import { colors, radii, spacing, typography } from "@/theme";

const highlights = [
  {
    title: "Verified travellers",
    body: "Every profile is tied to a verified mobile number.",
  },
  {
    title: "Fair cost sharing",
    body: "See the per-seat contribution before you book a ride.",
  },
  {
    title: "Built for India",
    body: "Intercity routes between the cities you travel every week.",
  },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const connected = isFirebaseConfigured();

  return (
    <AuthScaffold testID="welcome-screen">
      <View style={styles.hero}>
        <BrandMark size={54} />
        <AuthHeading
          eyebrow="Intercity carpooling"
          title="Share the road. Split the cost."
          subtitle="Travel between cities with people heading the same way. Join as a rider, or become a verified member and turn your empty seats into shared fuel money."
        />
      </View>

      <View style={styles.highlights}>
        {highlights.map((item) => (
          <View key={item.title} style={styles.highlightRow}>
            <View style={styles.highlightDot} />
            <View style={styles.highlightCopy}>
              <Text style={styles.highlightTitle}>{item.title}</Text>
              <Text style={typography.caption}>{item.body}</Text>
            </View>
          </View>
        ))}
      </View>

      {!connected ? (
        <NoticeBanner
          tone="info"
          title="OTP backend not connected yet"
          message="Phone verification needs the 2Factor.in Cloud Functions (sendOtp and verifyOtp) and Firebase config. You can explore the screens, but sign-in stays disabled until they are connected."
          testID="backend-status-banner"
        />
      ) : null}

      <View style={styles.actions}>
        <Button
          label="Get started"
          testID="get-started-button"
          onPress={() => router.push({ pathname: ROUTES.phone, params: { mode: "signup" } })}
        />
        <Button
          label="I already have an account"
          variant="secondary"
          testID="login-button"
          onPress={() => router.push({ pathname: ROUTES.phone, params: { mode: "login" } })}
        />
        {isDevLoginEnabled() ? (
          <Button
            label="Developer login (test accounts)"
            variant="ghost"
            testID="dev-login-entry"
            onPress={() => router.push(ROUTES.devLogin)}
          />
        ) : null}
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: spacing.lg,
  },
  highlights: {
    gap: spacing.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  highlightRow: {
    flexDirection: "row",
    gap: spacing.md,
    alignItems: "flex-start",
  },
  highlightDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
    marginTop: 6,
  },
  highlightCopy: {
    flex: 1,
    gap: 2,
  },
  highlightTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.ink,
  },
  actions: {
    gap: spacing.md,
  },
});
