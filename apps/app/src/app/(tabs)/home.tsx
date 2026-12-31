import { Redirect, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useAuth } from "@/features/auth/AuthProvider";
import { fetchDriverApplication } from "@/features/driver/driverService";
import { HomeScreen } from "@/features/home/HomeScreen";
import { ROUTES } from "@/lib/routes";
import { isVerifiedMember } from "@/lib/verification";
import { colors } from "@/theme";

export default function HomeRoute() {
  const { status, user, profile, profileLoading } = useAuth();
  const [verified, setVerified] = useState(false);

  const uid = user?.uid;
  useFocusEffect(
    useCallback(() => {
      if (!uid) {
        return undefined;
      }
      let active = true;
      fetchDriverApplication(uid).then((result) => {
        if (active) {
          setVerified(result.ok && isVerifiedMember(result.data));
        }
      });
      return () => {
        active = false;
      };
    }, [uid]),
  );

  if (status === "loading" || (status === "authenticated" && profileLoading && !profile)) {
    return (
      <View style={styles.loading} role="main" accessibilityLabel="Loading">
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (status !== "authenticated" || !user) {
    return <Redirect href={ROUTES.welcome} />;
  }

  if (!profile) {
    return <Redirect href={ROUTES.register} />;
  }

  return (
    <HomeScreen
      uid={user.uid}
      displayName={profile.name}
      photoURL={profile.photoURL ?? null}
      verified={verified}
    />
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
});
