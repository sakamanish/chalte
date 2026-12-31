import {
  fullNameSchema,
  genderSchema,
  normalizeEmail,
  optionalEmailSchema,
  type Gender,
} from "@chalte/validation";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { ROUTES } from "@/lib/routes";
import { Button } from "@/components/Button";
import { GenderSelector } from "@/components/GenderSelector";
import { NoticeBanner, type NoticeTone } from "@/components/NoticeBanner";
import { ProfilePhotoField } from "@/components/ProfilePhotoField";
import { TextField } from "@/components/TextField";
import { useAuth } from "@/features/auth/AuthProvider";
import { registerUserProfile } from "@/features/auth/authService";
import { colors, spacing, typography } from "@/theme";

export default function RegisterScreen() {
  const router = useRouter();
  const { user, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.name ?? "");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [photoURL, setPhotoURL] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [genderError, setGenderError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    tone: NoticeTone;
    title: string;
    message?: string;
  } | null>(null);

  const verified = Boolean(user);

  if (verified && profile) {
    return <Redirect href={ROUTES.root} />;
  }

  const handleSubmit = async () => {
    setNotice(null);
    const parsedName = fullNameSchema.safeParse(name);
    const parsedEmail = optionalEmailSchema.safeParse(email);
    const parsedGender = gender ? genderSchema.safeParse(gender) : null;

    setNameError(
      parsedName.success ? null : (parsedName.error.issues[0]?.message ?? "Enter your name"),
    );
    setEmailError(
      parsedEmail.success ? null : (parsedEmail.error.issues[0]?.message ?? "Enter a valid email"),
    );
    setGenderError(
      parsedGender && !parsedGender.success
        ? (parsedGender.error.issues[0]?.message ?? "Choose an option")
        : null,
    );
    if (!parsedName.success || !parsedEmail.success || (parsedGender && !parsedGender.success)) {
      return;
    }

    if (!user) {
      setNotice({
        tone: "warning",
        title: "Verify your phone first",
        message:
          "Profile setup opens once phone verification creates a Firebase session. No SMS is sent while the OTP service is not connected.",
      });
      return;
    }

    const normalizedEmail = normalizeEmail(parsedEmail.data);
    setSaving(true);
    const result = await registerUserProfile(user, {
      name: parsedName.data,
      ...(gender ? { gender } : {}),
      ...(normalizedEmail ? { email: normalizedEmail } : {}),
      ...(photoURL ? { photoURL } : {}),
    });
    setSaving(false);

    if (!result.ok) {
      setNotice({ tone: "error", title: result.title, message: result.message });
      return;
    }

    await refreshProfile();
    router.replace(ROUTES.root);
  };

  return (
    <AuthScaffold testID="register-screen">
      <AuthHeading
        eyebrow="Almost there"
        title="Set up your profile"
        subtitle="Add your name so travellers know who they're riding with. Email, gender and a photo are optional and can be edited later."
      />

      {!verified ? (
        <NoticeBanner
          tone="warning"
          title="Phone verification required"
          message="This screen saves to your verified Firebase account. Complete phone verification first."
          testID="register-locked-banner"
        />
      ) : null}

      <View style={styles.form}>
        {user ? (
          <ProfilePhotoField
            uid={user.uid}
            photoURL={photoURL}
            onChange={setPhotoURL}
            disabled={saving}
            initial={name.trim().charAt(0)}
          />
        ) : null}

        <TextField
          label="Full name"
          testID="name-input"
          value={name}
          onChangeText={(next) => {
            setName(next);
            if (nameError) {
              setNameError(null);
            }
            if (notice) {
              setNotice(null);
            }
          }}
          placeholder="e.g. Ananya Sharma"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          maxLength={60}
          editable={!saving}
          error={nameError}
        />

        <TextField
          label="Email (optional)"
          testID="email-input"
          value={email}
          onChangeText={(next) => {
            setEmail(next);
            if (emailError) {
              setEmailError(null);
            }
            if (notice) {
              setNotice(null);
            }
          }}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          maxLength={254}
          editable={!saving}
          error={emailError}
        />

        <GenderSelector
          value={gender}
          onChange={(next) => {
            setGender(next);
            if (genderError) {
              setGenderError(null);
            }
            if (notice) {
              setNotice(null);
            }
          }}
          disabled={saving}
          error={genderError}
          allowClear
        />

        {notice ? (
          <NoticeBanner
            tone={notice.tone}
            title={notice.title}
            message={notice.message}
            testID="register-notice"
          />
        ) : null}

        <Button
          label={saving ? "Saving profile…" : "Continue"}
          onPress={() => void handleSubmit()}
          loading={saving}
          testID="create-account-button"
        />
      </View>

      <View style={styles.switchRow}>
        <Text style={typography.caption}>Already registered?</Text>
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            router.replace({ pathname: ROUTES.phone, params: { mode: "login" } })
          }
        >
          <Text style={styles.switchLink}>Log in instead</Text>
        </Pressable>
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.lg,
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
});
