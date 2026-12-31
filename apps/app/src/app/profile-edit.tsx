import {
  fullNameSchema,
  genderSchema,
  normalizeEmail,
  optionalEmailSchema,
  type Gender,
} from "@chalte/validation";
import { Redirect, useRouter } from "expo-router";

import { ROUTES } from "@/lib/routes";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { GenderSelector } from "@/components/GenderSelector";
import { NoticeBanner, type NoticeTone } from "@/components/NoticeBanner";
import { ProfilePhotoField } from "@/components/ProfilePhotoField";
import { TextField } from "@/components/TextField";
import { useAuth } from "@/features/auth/AuthProvider";
import { updateUserProfile } from "@/features/auth/authService";
import { colors, spacing } from "@/theme";

export default function ProfileEditScreen() {
  const router = useRouter();
  const { status, user, profile, profileLoading, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.name ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [gender, setGender] = useState<Gender | null>(profile?.gender ?? null);
  const [photoURL, setPhotoURL] = useState<string | null>(profile?.photoURL ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    tone: NoticeTone;
    title: string;
    message?: string;
  } | null>(null);

  if (status === "loading" || (status === "authenticated" && profileLoading && !profile)) {
    return (
      <View style={styles.loading} role="main">
        <ActivityIndicator color={colors.primaryText} accessibilityLabel="Loading" />
      </View>
    );
  }

  if (status !== "authenticated") {
    return <Redirect href={ROUTES.welcome} />;
  }

  if (!profile || !user) {
    return <Redirect href={ROUTES.register} />;
  }

  const handleSave = async () => {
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
    if (!parsedName.success || !parsedEmail.success || (parsedGender && !parsedGender.success)) {
      return;
    }

    setSaving(true);
    const result = await updateUserProfile(profile.uid, {
      name: parsedName.data,
      email: normalizeEmail(parsedEmail.data),
      gender: gender ?? undefined,
      photoURL: photoChanged ? photoURL : undefined,
    });
    if (!result.ok) {
      setSaving(false);
      setNotice({ tone: "error", title: result.title, message: result.message });
      return;
    }
    await refreshProfile();
    setSaving(false);
    router.replace(ROUTES.profile);
  };

  return (
    <AuthScaffold
      onBack={() => router.replace(ROUTES.profile)}
      backLabel="Profile"
      testID="profile-edit-screen"
    >
      <AuthHeading
        eyebrow="Your account"
        title="Edit profile"
        subtitle="Update your name, photo and optional details. Your verified phone number can't be changed here."
      />

      <View style={styles.form}>
        <ProfilePhotoField
          uid={profile.uid}
          photoURL={photoURL}
          onChange={(next) => {
            setPhotoURL(next);
            setPhotoChanged(true);
          }}
          disabled={saving}
          initial={name.trim().charAt(0)}
        />

        <TextField
          label="Full name"
          testID="edit-name-input"
          value={name}
          onChangeText={(next) => {
            setName(next);
            if (nameError) {
              setNameError(null);
            }
          }}
          autoCapitalize="words"
          autoComplete="name"
          maxLength={60}
          editable={!saving}
          error={nameError}
        />

        <TextField
          label="Email (optional)"
          testID="edit-email-input"
          value={email}
          onChangeText={(next) => {
            setEmail(next);
            if (emailError) {
              setEmailError(null);
            }
          }}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          maxLength={254}
          editable={!saving}
          error={emailError}
        />

        <GenderSelector
          value={gender}
          onChange={setGender}
          disabled={saving}
          allowClear
          testIDPrefix="edit-gender"
        />

        {notice ? (
          <NoticeBanner
            tone={notice.tone}
            title={notice.title}
            message={notice.message}
            testID="profile-edit-notice"
          />
        ) : null}

        <Button
          label={saving ? "Saving…" : "Save changes"}
          onPress={() => void handleSave()}
          loading={saving}
          testID="save-profile-button"
        />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  form: {
    gap: spacing.lg,
  },
});
