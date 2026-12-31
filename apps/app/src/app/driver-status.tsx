import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthHeading, AuthScaffold } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { StatusChip } from "@/components/StatusChip";
import { useAuth } from "@/features/auth/AuthProvider";
import { fetchDriverApplication, type DriverApplication } from "@/features/driver/driverService";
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
  pending: "Your application is waiting for an admin to review your driving licence.",
  approved: "You're an approved driver. Only approved drivers can publish rides.",
  rejected: "Your application was rejected. Update your details and resubmit.",
  suspended: "Your driver access is suspended. Contact Chalte support for help.",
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
    return <Redirect href="/welcome" />;
  }

  if (!profile || !user) {
    return <Redirect href="/register" />;
  }

  return (
    <AuthScaffold
      onBack={() => router.replace("/profile")}
      backLabel="Profile"
      testID="driver-status-screen"
    >
      <AuthHeading
        eyebrow="Driver onboarding"
        title="Application status"
        subtitle="Track your driver verification. Only an admin can approve or reject an application."
      />

      {error ? (
        <NoticeBanner tone="error" title="Couldn't load your application" message={error} />
      ) : application === undefined ? (
        <ActivityIndicator
          color={colors.primaryText}
          testID="driver-application-loading"
          accessibilityLabel="Loading your application"
        />
      ) : application === null ? (
        <View style={styles.stack}>
          <NoticeBanner
            tone="info"
            title="No application yet"
            message="You haven't applied to drive with Chalte. Submit your driving licence and vehicle details to get started."
          />
          <Button
            label="Become a driver"
            onPress={() => router.push("/driver-apply")}
            testID="become-driver-button"
          />
        </View>
      ) : (
        <View style={styles.stack}>
          <View style={styles.statusRow}>
            <Text style={styles.statusHeading}>Current status</Text>
            <StatusChip tone={application.status} testID="application-status-chip" />
          </View>
          <Text style={typography.subtitle}>{statusCopy[application.status]}</Text>

          {application.status === "rejected" && application.reviewNote ? (
            <NoticeBanner
              tone="error"
              title="Reviewer note"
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
            <DetailRow label="Passenger seats" value={`${application.vehicle.passengerSeats}`} />
            <DetailRow label="Submitted" value={formatDate(application.submittedAt)} />
            {application.reviewedAt ? (
              <DetailRow label="Reviewed" value={formatDate(application.reviewedAt)} />
            ) : null}
          </View>

          <Text style={typography.caption}>
            Your licence file is stored privately. Only you and Chalte admins can view it.
          </Text>

          {application.status === "rejected" ? (
            <Button
              label="Update and resubmit"
              onPress={() => router.push("/driver-apply")}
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
