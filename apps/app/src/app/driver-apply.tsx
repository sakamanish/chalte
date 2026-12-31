import { driverApplicationSchema } from "@chalte/validation";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner, type NoticeTone } from "@/components/NoticeBanner";
import { TextField } from "@/components/TextField";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  fetchDriverApplication,
  LICENCE_MAX_BYTES,
  submitDriverApplication,
  uploadLicenceDocument,
} from "@/features/driver/driverService";
import { pickDocument, type PickedFile } from "@/lib/pickDocument";
import { ROUTES } from "@/lib/routes";
import type { UploadProgress } from "@/lib/uploadCore";
import { canSubmitVerification } from "@/lib/verification";
import { colors, radii, spacing, typography } from "@/theme";

function formatBytes(bytes: number | null): string {
  if (bytes === null) {
    return "";
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DriverApplyScreen() {
  const router = useRouter();
  const { status, user, profile, profileLoading } = useAuth();
  const [checking, setChecking] = useState(true);
  const [blocked, setBlocked] = useState(false);

  const [licenceNumber, setLicenceNumber] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [registration, setRegistration] = useState("");
  const [seats, setSeats] = useState("");
  const [licenceFile, setLicenceFile] = useState<PickedFile | null>(null);
  const [existingPath, setExistingPath] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [licenceError, setLicenceError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [uploadRetry, setUploadRetry] = useState<{ retryNumber: number; attemptsLeft: number } | null>(
    null,
  );
  const [notice, setNotice] = useState<{
    tone: NoticeTone;
    title: string;
    message?: string;
  } | null>(null);

  useEffect(() => {
    if (!user) {
      return undefined;
    }
    let active = true;
    fetchDriverApplication(user.uid).then((result) => {
      if (!active) {
        return;
      }
      if (result.ok && result.data) {
        if (result.data.status !== "rejected") {
          setBlocked(true);
        } else {
          setLicenceNumber(result.data.licenseNumber);
          setMake(result.data.vehicle.make);
          setModel(result.data.vehicle.model);
          setRegistration(result.data.vehicle.registrationNumber);
          setSeats(String(result.data.vehicle.passengerSeats));
          setExistingPath(result.data.licenceStoragePath);
        }
      }
      setChecking(false);
    });
    return () => {
      active = false;
    };
  }, [user]);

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

  if (blocked) {
    return <Redirect href={ROUTES.driverStatus} />;
  }

  if (checking) {
    return (
      <View style={styles.loading} role="main">
        <ActivityIndicator color={colors.primaryText} accessibilityLabel="Loading" />
      </View>
    );
  }

  const clearError = (key: string) => {
    setFieldErrors((current) => {
      if (!(key in current)) {
        return current;
      }
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handlePickLicence = async () => {
    setLicenceError(null);
    const picked = await pickDocument({
      imagesOnly: false,
      maxBytes: LICENCE_MAX_BYTES,
      tooLargeMessage: "Choose a licence file under 10 MB (image or PDF).",
    });
    if (!picked.ok) {
      if (!picked.canceled) {
        setLicenceError(picked.message);
      }
      return;
    }
    setLicenceFile(picked.file);
    setNotice(null);
  };

  const handleSubmit = async () => {
    setNotice(null);
    const parsed = driverApplicationSchema.safeParse({
      licenseNumber: licenceNumber,
      vehicle: {
        make,
        model,
        registrationNumber: registration,
        passengerSeats: seats.trim() === "" ? Number.NaN : Number(seats.trim()),
      },
    });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".");
        if (!(key in errors)) {
          errors[key] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});

    if (!licenceFile && !existingPath) {
      setLicenceError("Upload a photo or PDF of your licence.");
      return;
    }

    setSubmitting(true);
    // Re-check the stored status before uploading: the fixed licence path must
    // never replace the file attached to a pending or approved application.
    const current = await fetchDriverApplication(user.uid);
    if (!current.ok) {
      setSubmitting(false);
      setNotice({ tone: "error", title: current.title, message: current.message });
      return;
    }
    if (!canSubmitVerification(current.data)) {
      setSubmitting(false);
      setNotice({
        tone: "error",
        title: "Verification already submitted",
        message:
          current.data?.status === "approved"
            ? "You are already a verified member, so your licence on file was not changed."
            : "Your verification is already under review, so your licence on file was not changed.",
      });
      return;
    }

    let licenceStoragePath = existingPath;
    if (licenceFile) {
      setUploadProgress({ bytesTransferred: 0, totalBytes: licenceFile.size ?? 0, percent: 0 });
      setUploadRetry(null);
      const upload = await uploadLicenceDocument(user.uid, licenceFile, {
        onProgress: setUploadProgress,
        onRetry: (retryNumber, attemptsLeft) => setUploadRetry({ retryNumber, attemptsLeft }),
      });
      setUploadProgress(null);
      setUploadRetry(null);
      if (!upload.ok) {
        setSubmitting(false);
        setNotice({ tone: "error", title: upload.title, message: upload.message });
        return;
      }
      licenceStoragePath = upload.data.storagePath;
    }
    if (!licenceStoragePath) {
      setSubmitting(false);
      setLicenceError("Upload a photo or PDF of your licence.");
      return;
    }

    const result = await submitDriverApplication(user.uid, parsed.data, licenceStoragePath);
    setSubmitting(false);
    if (!result.ok) {
      setNotice({ tone: "error", title: result.title, message: result.message });
      return;
    }
    router.replace(ROUTES.driverStatus);
  };

  const isResubmission = existingPath !== null;
  const licenceLabel = licenceFile
    ? `${licenceFile.name}${licenceFile.size !== null ? ` (${formatBytes(licenceFile.size)})` : ""}`
    : existingPath
      ? "Current licence on file — choose a new file to replace it"
      : "No file chosen yet";

  return (
    <AuthScaffold
      onBack={() => router.replace(ROUTES.profile)}
      backLabel="Profile"
      testID="driver-apply-screen"
    >
      <AuthHeading
        eyebrow="Member verification"
        title={isResubmission ? "Resubmit your verification" : "Become a verified member"}
        subtitle="Share your licence and vehicle details. An admin reviews every application before you can host rides. You only verify once."
      />

      <View style={styles.form}>
        <TextField
          label="Licence number"
          testID="licence-number-input"
          value={licenceNumber}
          onChangeText={(next) => {
            setLicenceNumber(next);
            clearError("licenseNumber");
          }}
          placeholder="e.g. DL0420110149646"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={20}
          editable={!submitting}
          error={fieldErrors.licenseNumber ?? null}
        />

        <View style={styles.uploadBlock}>
          <Text style={styles.label}>Licence photo or PDF</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Upload licence"
            testID="pick-licence-button"
            disabled={submitting}
            onPress={() => void handlePickLicence()}
            style={({ pressed }) => [
              styles.uploadButton,
              pressed && styles.pressed,
              submitting && styles.disabled,
            ]}
          >
            <Text style={styles.uploadButtonText}>
              {licenceFile ? "Change licence file" : "Upload licence"}
            </Text>
          </Pressable>
          <Text style={styles.fileName} testID="licence-file-name">
            {licenceLabel}
          </Text>
          {licenceError ? (
            <Text style={styles.errorText} testID="licence-error">
              {licenceError}
            </Text>
          ) : (
            <Text style={typography.caption}>
              JPG, PNG, WebP, HEIC or PDF up to 10 MB. Stored privately — only you and Chalte admins
              can view it.
            </Text>
          )}
          {uploadProgress ? (
            <View style={styles.progressBlock} testID="licence-upload-progress">
              <View
                style={styles.progressTrack}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: Math.round(uploadProgress.percent * 100) }}
              >
                <View style={[styles.progressFill, { width: `${Math.round(uploadProgress.percent * 100)}%` }]} />
              </View>
              <Text style={styles.fileName}>
                {uploadRetry
                  ? `Connection dropped — retry ${uploadRetry.retryNumber} (${uploadRetry.attemptsLeft} left)…`
                  : `Uploading… ${Math.round(uploadProgress.percent * 100)}%`}
              </Text>
            </View>
          ) : null}
        </View>

        <TextField
          label="Vehicle make"
          testID="vehicle-make-input"
          value={make}
          onChangeText={(next) => {
            setMake(next);
            clearError("vehicle.make");
          }}
          placeholder="e.g. Maruti Suzuki"
          autoCapitalize="words"
          maxLength={40}
          editable={!submitting}
          error={fieldErrors["vehicle.make"] ?? null}
        />

        <TextField
          label="Vehicle model"
          testID="vehicle-model-input"
          value={model}
          onChangeText={(next) => {
            setModel(next);
            clearError("vehicle.model");
          }}
          placeholder="e.g. Ertiga"
          autoCapitalize="words"
          maxLength={40}
          editable={!submitting}
          error={fieldErrors["vehicle.model"] ?? null}
        />

        <TextField
          label="Registration number"
          testID="vehicle-registration-input"
          value={registration}
          onChangeText={(next) => {
            setRegistration(next);
            clearError("vehicle.registrationNumber");
          }}
          placeholder="e.g. KA01AB1234"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={16}
          editable={!submitting}
          error={fieldErrors["vehicle.registrationNumber"] ?? null}
        />

        <TextField
          label="Seats available for riders"
          testID="passenger-seats-input"
          value={seats}
          onChangeText={(next) => {
            setSeats(next.replace(/[^0-9]/g, ""));
            clearError("vehicle.passengerSeats");
          }}
          placeholder="e.g. 3"
          keyboardType="number-pad"
          maxLength={1}
          editable={!submitting}
          hint="Seats for riders, not counting you as the ride host (1–6)."
          error={fieldErrors["vehicle.passengerSeats"] ?? null}
        />

        {notice ? (
          <NoticeBanner
            tone={notice.tone}
            title={notice.title}
            message={notice.message}
            testID="driver-apply-notice"
          />
        ) : null}

        <Button
          label={
            submitting
              ? uploadProgress
                ? `Uploading ${Math.round(uploadProgress.percent * 100)}%…`
                : isResubmission
                  ? "Resubmitting…"
                  : "Submitting…"
              : isResubmission
                ? "Resubmit verification"
                : "Submit verification"
          }
          onPress={() => void handleSubmit()}
          loading={submitting}
          testID="submit-application-button"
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
  label: typography.label,
  uploadBlock: {
    gap: 6,
  },
  uploadButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.lg,
  },
  uploadButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.primaryText,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.55,
  },
  fileName: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.error,
  },
  progressBlock: {
    gap: 4,
    marginTop: 4,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primarySoft,
    overflow: "hidden",
  },
  progressFill: {
    height: 6,
    backgroundColor: colors.primary,
  },
});
