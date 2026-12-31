import { Redirect } from "expo-router";

import { ROUTES } from "@/lib/routes";
import { Tabs } from "expo-router/js-tabs";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TabIcon, type TabIconName } from "@/components/TabIcon";
import { useAuth } from "@/features/auth/AuthProvider";
import { colors, spacing } from "@/theme";

interface TabDefinition {
  name: string;
  title: string;
  icon: TabIconName;
}

const TAB_DEFINITIONS: TabDefinition[] = [
  { name: "home", title: "Home", icon: "home" },
  { name: "search", title: "Search", icon: "search" },
  { name: "publish", title: "Publish", icon: "publish" },
  { name: "activity", title: "Activity", icon: "activity" },
  { name: "profile", title: "Profile", icon: "profile" },
];

const TAB_ICON_SIZE = 22;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { status, profile, profileLoading } = useAuth();

  if (status === "loading" || (status === "authenticated" && profileLoading && !profile)) {
    return (
      <View style={styles.loading} role="main" accessibilityLabel="Loading">
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (status !== "authenticated") {
    return <Redirect href={ROUTES.welcome} />;
  }

  if (!profile) {
    return <Redirect href={ROUTES.register} />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.primaryText,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 72 + insets.bottom,
          paddingTop: spacing.sm,
          paddingBottom: spacing.sm + insets.bottom,
          paddingHorizontal: spacing.xs,
        },
        tabBarLabelStyle: styles.tabLabel,
        tabBarHideOnKeyboard: true,
      }}
    >
      {TAB_DEFINITIONS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarAccessibilityLabel: `${tab.title} tab`,
            tabBarButtonTestID: `tab-${tab.name}`,
            tabBarIcon: ({ focused, color }) => (
              <View style={[styles.iconPill, focused && styles.iconPillActive]}>
                <TabIcon
                  name={tab.icon}
                  color={typeof color === "string" ? color : colors.muted}
                  focused={focused}
                  size={TAB_ICON_SIZE}
                />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
    marginTop: 2,
  },
  iconPill: {
    width: 46,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  iconPillActive: {
    backgroundColor: colors.primarySoft,
  },
});
