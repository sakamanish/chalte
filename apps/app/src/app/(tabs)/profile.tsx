import { formatIndiaPhone } from "@chalte/validation";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";

import { AuthHeading } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { StatusChip } from "@/components/StatusChip";
import { TabScreen } from "@/components/TabScreen";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useAuth } from "@/features/auth/AuthProvider";
import type { AuthFailure } from "@/features/auth/authService";
import { fetchDriverApplication, type DriverApplication } from "@/features/driver/driverService";
import { ROUTES } from "@/lib/routes";
import { TrustSafetySection } from "@/features/trust/TrustSafetySection";
import { isVerifiedMember } from "@/lib/verification";
import { colors, radii, spacing, typography } from "@/theme";

export default function ProfileScreen() {
  const router = useRouter();
  const { status, user, profile, profileLoading, signOut } = useAuth();
  const [application, setApplication] = useState<DriverApplication | null | undefined>(undefined);
  const [appError, setAppError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailure, setSignOutFailure] = useState<AuthFailure | null>(null);

  const loadApplication = useCallback(() => {
    if (!user) {
      return undefined;
    }
    let active = true;
    setAppError(null);
    fetchDriverApplication(user.uid).then((result) => {
      if (!active) {
        return;
      }
      if (result.ok) {
        setApplication(result.data);
      } else {
        setApplication(null);
        setAppError(result.message);
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

  useFocusEffect(loadApplication);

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

  if (!profile) {
    return <Redirect href={ROUTES.register} />;
  }

  const initial = profile.name.trim().charAt(0).toUpperCase() || "?";
  const phoneDigits = profile.phone.replace(/^\+91/, "");
  const genderLabel = profile.gender
    ? profile.gender.charAt(0).toUpperCase() + profile.gender.slice(1)
    : "Not specified";

  const handleSignOut = async () => {
    setSignOutFailure(null);
    setSigningOut(true);
    const result = await signOut();
    setSigningOut(false);
    if (!result.ok) {
      setSignOutFailure(result);
      return;
    }
    router.replace(ROUTES.welcome);
  };

  return (
    <TabScreen testID="profile-screen">
      <AuthHeading
        eyebrow="Your account"
        title="Profile"
        subtitle="Your details for bookings and member verification."
      />

      <View style={styles.identityRow}>
        {profile.photoURL ? (
          <Image
            source={{ uri: profile.photoURL }}
            style={styles.avatar}
            accessibilityLabel={`${profile.name} profile photo`}
            testID="profile-avatar"
          />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitial}>{initial}</Text>
          </View>
        )}
        <View style={styles.identityCopy}>
          <Text style={styles.name}>{profile.name}</Text>
          {isVerifiedMember(application) ? <VerifiedBadge testID="profile-verified-badge" /> : null}
          <Text style={styles.caption}>Member account</Text>
        </View>
      </View>

      <View style={styles.detailCard}>
        <DetailRow label="Phone" value={formatIndiaPhone(phoneDigits)} />
        <DetailRow label="Email" value={profile.email ?? "Not added"} />
        <DetailRow label="Gender" value={genderLabel} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Host with Chalte</Text>
        {appError ? (
          <NoticeBanner tone="error" title="Couldn't load verification status" message={appError} />
        ) : application === undefined ? (
          <ActivityIndicator
            color={colors.primaryText}
            testID="driver-status-loading"
            accessibilityLabel="Loading verification status"
          />
        ) : application ? (
          <View style={styles.driverCard}>
            <View style={styles.driverStatusRow}>
              <Text style={styles.driverLabel}>Verification status</Text>
              <StatusChip tone={application.status} testID="profile-driver-status" />
            </View>
            <Text style={typography.caption}>
              {application.status === "approved"
                ? "You're a verified member. Your badge appears here and on Home, and you can host rides without verifying again."
                : application.status === "pending"
                  ? "An admin is reviewing your licence and vehicle details."
                  : application.status === "rejected"
                    ? "Your application wasn't approved. Update it and resubmit."
                    : "Your hosting access is suspended."}
            </Text>
            <View style={styles.buttonGroup}>
              {application.status === "rejected" ? (
                <Button
                  label="Update and resubmit verification"
                  onPress={() => router.push(ROUTES.driverApply)}
                  testID="resubmit-driver-button"
                />
              ) : null}
              <Button
                label="View verification status"
                variant="secondary"
                onPress={() => router.push(ROUTES.driverStatus)}
                testID="view-driver-status-button"
              />
            </View>
          </View>
        ) : (
          <View style={styles.driverCard}>
            <Text style={typography.caption}>
              Verify once with your licence and vehicle details to host rides. An admin reviews
              every application, then your verified badge stays on your account.
            </Text>
            <Button
              label="Become a verified member"
              onPress={() => router.push(ROUTES.driverApply)}
              testID="become-driver-button"
            />
          </View>
        )}
      </View>

      {user ? <TrustSafetySection uid={user.uid} /> : null}

      {signOutFailure ? (
        <NoticeBanner
          tone="error"
          title={signOutFailure.title}
          message={signOutFailure.message}
          testID="profile-signout-error"
        />
      ) : null}

      <View style={styles.buttonGroup}>
        <Button
          label="Edit profile"
          variant="secondary"
          onPress={() => router.push(ROUTES.profileEdit)}
          testID="edit-profile-button"
        />
        <Button
          label={signingOut ? "Signing out…" : "Sign out"}
          variant="ghost"
          onPress={() => void handleSignOut()}
          loading={signingOut}
          testID="sign-out-button"
        />
      </View>
    </TabScreen>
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
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.onPrimary,
  },
  identityCopy: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.ink,
  },
  caption: typography.caption,
  detailCard: {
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
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  driverCard: {
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  driverStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  driverLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  buttonGroup: {
    gap: spacing.md,
  },
});
