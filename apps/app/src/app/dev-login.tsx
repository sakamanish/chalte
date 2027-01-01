import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { TextField } from "@/components/TextField";
import { devLoginWithEmail } from "@/features/auth/devLoginService";
import { DEV_LOGIN_ACCOUNTS, devLoginPassword, isDevLoginEnabled } from "@/lib/devLogin";
import { ROUTES } from "@/lib/routes";
import { colors, radii, spacing, typography } from "@/theme";

export default function DevLoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isDevLoginEnabled()) {
    return (
      <AuthScaffold onBack={() => router.back()} testID="dev-login-disabled">
        <NoticeBanner
          tone="warning"
          title="Developer login is disabled"
          message="This screen only works in a development build with EXPO_PUBLIC_DEV_LOGIN=true and EXPO_PUBLIC_USE_FIREBASE_EMULATORS=true."
          testID="dev-login-disabled-banner"
        />
      </AuthScaffold>
    );
  }

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      setError("Enter the test account email and password.");
      return;
    }
    setError(null);
    setBusy(true);
    const result = await devLoginWithEmail(email, password);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.replace(ROUTES.root);
  };

  return (
    <AuthScaffold onBack={() => router.back()} testID="dev-login-screen">
      <AuthHeading
        eyebrow="Test mode"
        title="Developer login"
        subtitle="Signs in to the local Firebase Auth emulator with a seeded test account. Never available in production builds."
      />

      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>TEST SESSION · NOT PRODUCTION</Text>
        <Text style={styles.bannerBody}>
          No SMS is sent. Accounts come from the emulator seed script, not from real users.
        </Text>
      </View>

      <View style={styles.form}>
        <View style={styles.accountRow}>
          {DEV_LOGIN_ACCOUNTS.map((account) => (
            <Button
              key={account.key}
              label={account.label}
              variant="secondary"
              testID={`dev-login-account-${account.key}`}
              onPress={() => {
                setEmail(account.email);
                setPassword(devLoginPassword());
                setError(null);
              }}
            />
          ))}
        </View>
        {!devLoginPassword() ? (
          <Text style={styles.hint}>
            Set EXPO_PUBLIC_DEV_LOGIN_PASSWORD to the seed script password to use the quick-fill buttons.
          </Text>
        ) : null}
        <TextField
          label="Test account email"
          testID="dev-login-email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="off"
          textContentType="none"
          editable={!busy}
          placeholder="rider@chalte.test"
        />
        <TextField
          label="Test account password"
          testID="dev-login-password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="off"
          textContentType="none"
          editable={!busy}
          onSubmitEditing={() => void handleSignIn()}
          returnKeyType="done"
        />

        {error ? (
          <NoticeBanner tone="error" title="Couldn't sign in" message={error} testID="dev-login-error" />
        ) : null}

        <Button
          label={busy ? "Signing in…" : "Sign in as test account"}
          onPress={() => void handleSignIn()}
          loading={busy}
          testID="dev-login-submit"
        />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  bannerTitle: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    color: colors.warning,
  },
  bannerBody: {
    ...typography.caption,
    color: colors.inkSoft,
  },
  form: {
    gap: spacing.md,
  },
  accountRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  hint: {
    ...typography.caption,
    color: colors.muted,
  },
});
