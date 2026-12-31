import { INDIA_DIAL_CODE, phoneNumberSchema, toE164India } from "@chalte/validation";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { TextField } from "@/components/TextField";
import { requestOtp, type AuthFailure } from "@/features/auth/authService";
import { ROUTES } from "@/lib/routes";
import { colors, spacing, typography } from "@/theme";

export default function PhoneScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode = params.mode === "login" ? "login" : "signup";
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);

  const handleContinue = async () => {
    const parsed = phoneNumberSchema.safeParse(phone);
    if (!parsed.success) {
      setPhoneError(parsed.error.issues[0]?.message ?? "Enter a valid mobile number");
      return;
    }
    setPhoneError(null);
    setFailure(null);
    setSending(true);
    const result = await requestOtp(toE164India(parsed.data));
    setSending(false);

    if (result.ok) {
      router.push({
        pathname: ROUTES.otp,
        params: { phone: parsed.data, mode, state: "sent" },
      });
      return;
    }

    if (result.code === "backend_missing") {
      router.push({
        pathname: ROUTES.otp,
        params: { phone: parsed.data, mode, state: "unavailable" },
      });
      return;
    }

    setFailure(result);
  };

  const isLogin = mode === "login";

  return (
    <AuthScaffold onBack={() => router.back()} testID="phone-screen">
      <AuthHeading
        eyebrow={isLogin ? "Welcome back" : "Create your account"}
        title={isLogin ? "Log in with your phone" : "What's your mobile number?"}
        subtitle={
          isLogin
            ? "Enter the number linked to your Chalte account and verify it with a one-time code."
            : "We'll text you a 6-digit code to confirm it's really you. Your number is never shown to other travellers."
        }
      />

      <View style={styles.form}>
        <TextField
          label="Mobile number"
          testID="phone-input"
          value={phone}
          onChangeText={(next) => {
            setPhone(next.replace(/\D/g, "").slice(0, 10));
            if (phoneError) {
              setPhoneError(null);
            }
            if (failure) {
              setFailure(null);
            }
          }}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={10}
          autoFocus
          editable={!sending}
          error={phoneError}
          hint={`${INDIA_DIAL_CODE} · 10-digit Indian mobile number`}
          returnKeyType="done"
          onSubmitEditing={() => void handleContinue()}
          prefix={
            <View style={styles.prefix}>
              <Text style={styles.prefixCode}>{INDIA_DIAL_CODE}</Text>
              <Text style={styles.prefixCountry}>India</Text>
            </View>
          }
        />

        {failure ? (
          <NoticeBanner
            tone={failure.code === "rate_limited" ? "warning" : "error"}
            title={failure.title}
            message={failure.message}
            testID="phone-error-banner"
          />
        ) : null}

        <Button
          label={sending ? "Sending code…" : "Send OTP"}
          onPress={() => void handleContinue()}
          loading={sending}
          testID="send-otp-button"
        />
      </View>

      <View style={styles.switchRow}>
        <Text style={typography.caption}>
          {isLogin ? "New to Chalte?" : "Already have an account?"}
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            router.replace({
              pathname: ROUTES.phone,
              params: { mode: isLogin ? "signup" : "login" },
            })
          }
          testID="mode-switch-button"
        >
          <Text style={styles.switchLink}>{isLogin ? "Create an account" : "Log in"}</Text>
        </Pressable>
      </View>

      <Text style={styles.disclaimer}>
        By continuing, you agree to receive a one-time verification code by SMS. Message rates may
        apply.
      </Text>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.lg,
  },
  prefix: {
    alignItems: "center",
    gap: 1,
    minWidth: 52,
  },
  prefixCode: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  prefixCountry: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  switchLink: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primaryText,
  },
  disclaimer: {
    ...typography.caption,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
