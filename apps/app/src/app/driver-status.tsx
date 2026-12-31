import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { StatusChip } from "@/components/StatusChip";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useAuth } from "@/features/auth/AuthProvider";
import { fetchDriverApplication, type DriverApplication } from "@/features/driver/driverService";
import { ROUTES } from "@/lib/routes";
import { canSubmitVerification, isVerifiedMember } from "@/lib/verification";
import { colors, radii, spacing, typography } from "@/theme";

function formatDate(value: DriverApplication["submittedAt"]): string {
  if (!value) {
    return "—";
  }
  try {
    return value.toDate().toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

const statusCopy: Record<DriverApplication["status"], string> = {
  pending: "Your licence is waiting for an admin to review it. You'll get a verified badge once approved.",
  approved: "You're a verified member. Your badge is shown on your profile, and you can host rides without submitting your licence again.",
  rejected: "Your application wasn't approved. Read the reviewer's note, update your details and resubmit.",
  suspended: "Your hosting access is suspended. Contact Chalte support for help.",
};

export default function DriverStatusScreen() {
  const router = useRouter();
  const { status, user, profile, profileLoading } = useAuth();
  const [application, setApplication] = useState<DriverApplication | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!user) {
      return undefined;
    }
    let active = true;
    setError(null);
    fetchDriverApplication(user.uid).then((result) => {
      if (!active) {
        return;
      }
      if (result.ok) {
        setApplication(result.data);
      } else {
        setApplication(null);
        setError(result.message);
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

  useFocusEffect(load);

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

  return (
    <AuthScaffold
      onBack={() => router.replace(ROUTES.profile)}
      backLabel="Profile"
      testID="driver-status-screen"
    >
      <AuthHeading
        eyebrow="Member verification"
        title="Verification status"
        subtitle="You verify once. Only an admin can approve or reject an application, and an approved badge stays on your account."
      />

      {error ? (
        <View style={styles.stack}>
          <NoticeBanner tone="error" title="Couldn't load your verification" message={error} />
          <Button label="Try again" onPress={() => router.replace(ROUTES.driverStatus)} />
        </View>
      ) : application === undefined ? (
        <ActivityIndicator
          color={colors.primaryText}
          testID="driver-application-loading"
          accessibilityLabel="Loading your verification"
        />
      ) : application === null ? (
        <View style={styles.stack}>
          <NoticeBanner
            tone="info"
            title="Not verified yet"
            message="Submit your licence and vehicle details once. An admin reviews them, and then you can host rides with a verified badge."
          />
          <Button
            label="Become a verified member"
            onPress={() => router.push(ROUTES.driverApply)}
            testID="become-driver-button"
          />
        </View>
      ) : (
        <View style={styles.stack}>
          <View style={styles.statusRow}>
            <Text style={styles.statusHeading}>Current status</Text>
            <StatusChip tone={application.status} testID="application-status-chip" />
          </View>
          {isVerifiedMember(application) ? <VerifiedBadge testID="status-verified-badge" /> : null}
          <Text style={typography.subtitle}>{statusCopy[application.status]}</Text>

          {application.status === "rejected" && application.reviewNote ? (
            <NoticeBanner
              tone="error"
              title="Reason from reviewer"
              message={application.reviewNote}
              testID="review-note-banner"
            />
          ) : null}

          <View style={styles.card}>
            <DetailRow label="Licence number" value={application.licenseNumber} />
            <DetailRow
              label="Vehicle"
              value={`${application.vehicle.make} ${application.vehicle.model}`}
            />
            <DetailRow label="Registration" value={application.vehicle.registrationNumber} />
            <DetailRow label="Seats for riders" value={`${application.vehicle.passengerSeats}`} />
            <DetailRow label="Submitted" value={formatDate(application.submittedAt)} />
            {application.reviewedAt ? (
              <DetailRow label="Reviewed" value={formatDate(application.reviewedAt)} />
            ) : null}
          </View>

          <Text style={typography.caption}>
            Your licence file is stored privately. Only you and Chalte admins can view it.
          </Text>

          {canSubmitVerification(application) && application.status === "rejected" ? (
            <Button
              label="Update and resubmit verification"
              onPress={() => router.push(ROUTES.driverApply)}
              testID="resubmit-driver-button"
            />
          ) : null}
        </View>
      )}
    </AuthScaffold>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  stack: {
    gap: spacing.lg,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  statusHeading: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  card: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
    flexShrink: 1,
    textAlign: "right",
  },
});
