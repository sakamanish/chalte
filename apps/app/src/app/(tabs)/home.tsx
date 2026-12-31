import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useAuth } from "@/features/auth/AuthProvider";
import { HomeScreen } from "@/features/home/HomeScreen";
import { colors } from "@/theme";

export default function HomeRoute() {
  const { status, user, profile, profileLoading } = useAuth();

  if (status === "loading" || (status === "authenticated" && profileLoading && !profile)) {
    return (
      <View style={styles.loading} role="main" accessibilityLabel="Loading">
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (status !== "authenticated" || !user) {
    return <Redirect href="/welcome" />;
  }

  if (!profile) {
    return <Redirect href="/register" />;
  }

  return (
    <HomeScreen uid={user.uid} displayName={profile.name} photoURL={profile.photoURL ?? null} />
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
