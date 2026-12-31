import { formatIndiaPhone, otpSchema } from "@chalte/validation";
import { useLocalSearchParams, useRouter } from "expo-router";

import { ROUTES } from "@/lib/routes";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { OtpInput } from "@/components/OtpInput";
import {
  backendMissingFailure,
  requestOtp,
  verifyOtp,
  type AuthFailure,
} from "@/features/auth/authService";
import { colors, spacing, typography } from "@/theme";

const RESEND_SECONDS = 30;

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function OtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string; mode?: string; state?: string }>();
  const phone = typeof params.phone === "string" ? params.phone : "";
  const mode = params.mode === "login" ? "login" : "signup";
  const unavailableOnMount = params.state === "unavailable";

  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const [failure, setFailure] = useState<AuthFailure | null>(
    unavailableOnMount ? backendMissingFailure() : null,
  );
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (secondsLeft <= 0) {
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((current) => current - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  if (!phone) {
    return (
      <AuthScaffold onBack={() => router.replace(ROUTES.welcome)} testID="otp-screen">
        <AuthHeading
          title="Enter your number first"
          subtitle="We need a mobile number to send your verification code."
        />
        <Button label="Go to phone entry" onPress={() => router.replace(ROUTES.phone)} />
      </AuthScaffold>
    );
  }

  const handleVerify = async () => {
    const parsed = otpSchema.safeParse(code);
    if (!parsed.success) {
      setCodeError(parsed.error.issues[0]?.message ?? "Enter the 6-digit OTP");
      return;
    }
    setCodeError(null);
    setFailure(null);
    setSuccess(null);
    setVerifying(true);
    const result = await verifyOtp(`+91${phone}`, parsed.data);
    setVerifying(false);

    if (!result.ok) {
      setFailure(result);
      return;
    }

    setSuccess("Phone verified. Opening your account…");
    router.replace(ROUTES.root);
  };

  const handleResend = async () => {
    if (resending || secondsLeft > 0) {
      return;
    }
    setFailure(null);
    setSuccess(null);
    setResending(true);
    const result = await requestOtp(`+91${phone}`);
    setResending(false);
    if (!result.ok) {
      setFailure(result);
      return;
    }
    setCode("");
    setCodeError(null);
    setSecondsLeft(RESEND_SECONDS);
    setSuccess("A new code is on its way.");
  };

  const unavailable = failure?.code === "backend_missing";

  return (
    <AuthScaffold
      onBack={() => router.replace({ pathname: ROUTES.phone, params: { mode } })}
      backLabel="Change number"
      testID="otp-screen"
    >
      <AuthHeading
        eyebrow="Verify your number"
        title="Enter the 6-digit code"
        subtitle={
          unavailable
            ? `Verification for ${formatIndiaPhone(phone)} is waiting on the OTP backend.`
            : `We sent a 6-digit code by SMS to ${formatIndiaPhone(phone)}.`
        }
      />

      {failure ? (
        <NoticeBanner
          tone={failure.code === "rate_limited" ? "warning" : "error"}
          title={failure.title}
          message={failure.message}
          testID="otp-notice-banner"
        />
      ) : null}

      {success ? <NoticeBanner tone="success" title={success} testID="otp-success-banner" /> : null}

      <View style={styles.form}>
        <View style={styles.codeBlock}>
          <Text style={styles.codeLabel}>One-time password</Text>
          <OtpInput
            value={code}
            onChangeText={(next) => {
              setCode(next);
              if (codeError) {
                setCodeError(null);
              }
              if (failure) {
                setFailure(null);
              }
            }}
            error={Boolean(codeError)}
            disabled={verifying}
            autoFocus
            testID="otp-input"
          />
          {codeError ? (
            <Text style={styles.errorText} testID="otp-input-error">
              {codeError}
            </Text>
          ) : null}
        </View>

        <Button
          label={verifying ? "Verifying…" : "Verify & continue"}
          onPress={() => void handleVerify()}
          loading={verifying}
          disabled={code.length !== 6}
          testID="verify-otp-button"
        />

        <View style={styles.resendRow}>
          <Text style={typography.caption}>Didn’t get the code?</Text>
          {resending ? (
            <ActivityIndicator
              size="small"
              color={colors.primaryText}
              accessibilityLabel="Loading"
            />
          ) : (
            <Button
              label={secondsLeft > 0 ? `Resend in ${formatCountdown(secondsLeft)}` : "Resend code"}
              variant="ghost"
              onPress={() => void handleResend()}
              disabled={secondsLeft > 0}
              testID="resend-otp-button"
              style={styles.resendButton}
            />
          )}
        </View>
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.lg,
  },
  codeBlock: {
    gap: spacing.sm,
  },
  codeLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
    letterSpacing: 0.2,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.error,
  },
  resendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  resendButton: {
    paddingHorizontal: spacing.sm,
  },
});
