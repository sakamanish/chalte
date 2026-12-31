import { pickDocument } from "@/lib/pickDocument";
import { PROFILE_PHOTO_MAX_BYTES, uploadProfilePhoto } from "@/features/profile/profileService";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing, typography } from "@/theme";

interface ProfilePhotoFieldProps {
  uid: string;
  photoURL: string | null;
  onChange: (photoURL: string | null) => void;
  disabled?: boolean;
  initial: string;
}

export function ProfilePhotoField({
  uid,
  photoURL,
  onChange,
  disabled = false,
  initial,
}: ProfilePhotoFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePick = async () => {
    setError(null);
    const picked = await pickDocument({
      imagesOnly: true,
      maxBytes: PROFILE_PHOTO_MAX_BYTES,
      tooLargeMessage: "Choose an image under 5 MB.",
    });
    if (!picked.ok) {
      if (!picked.canceled) {
        setError(picked.message);
      }
      return;
    }
    setUploading(true);
    const result = await uploadProfilePhoto(uid, picked.file);
    setUploading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onChange(result.data.photoURL);
  };

  return (
    <View style={styles.block}>
      <Text style={typography.label}>Profile photo (optional)</Text>
      <View style={styles.row}>
        {photoURL ? (
          <Image
            source={{ uri: photoURL }}
            style={styles.photo}
            accessibilityLabel="Profile photo preview"
            testID="profile-photo-preview"
          />
        ) : (
          <View style={[styles.photo, styles.placeholder]}>
            <Text style={styles.initial}>{initial.toUpperCase() || "?"}</Text>
          </View>
        )}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={photoURL ? "Change profile photo" : "Choose profile photo"}
            testID="pick-photo-button"
            disabled={disabled || uploading}
            onPress={() => void handlePick()}
            style={({ pressed }) => [
              styles.pickButton,
              pressed && styles.pressed,
              (disabled || uploading) && styles.disabled,
            ]}
          >
            <Text style={styles.pickText}>
              {uploading ? "Uploading…" : photoURL ? "Change photo" : "Choose photo"}
            </Text>
          </Pressable>
          {photoURL ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove profile photo"
              testID="remove-photo-button"
              disabled={disabled || uploading}
              onPress={() => {
                setError(null);
                onChange(null);
              }}
            >
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {error ? (
        <Text style={styles.errorText} testID="photo-error">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  photo: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.primary,
  },
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  initial: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.onPrimary,
  },
  actions: {
    gap: spacing.sm,
    alignItems: "flex-start",
  },
  pickButton: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  pickText: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primaryText,
  },
  removeText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.error,
    paddingVertical: 4,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.55,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.error,
  },
});
