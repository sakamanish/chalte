import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AuthHeading } from "@/components/AuthScaffold";
import { TabScreen } from "@/components/TabScreen";
import { useAuth } from "@/features/auth/AuthProvider";
import { HostRidesPanel } from "@/features/bookings/HostRidesPanel";
import { JoinedRidesPanel } from "@/features/bookings/MyRequestsPanel";
import { colors, radii, spacing } from "@/theme";

type ActivityTab = "published" | "joined";

const TABS: { key: ActivityTab; label: string }[] = [
  { key: "published", label: "Published by Me" },
  { key: "joined", label: "Joined Rides" },
];

export default function ActivityRoute() {
  const { user } = useAuth();
  const [tab, setTab] = useState<ActivityTab>("published");

  return (
    <TabScreen testID="activity-screen">
      <AuthHeading
        eyebrow="Your rides"
        title="My Rides"
        subtitle="Manage the rides you host and follow the rides you asked to join."
      />

      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((entry) => {
          const selected = tab === entry.key;
          return (
            <Pressable
              key={entry.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(entry.key)}
              style={[styles.tab, selected && styles.tabSelected]}
              testID={`my-rides-tab-${entry.key}`}
            >
              <Text style={[styles.tabText, selected && styles.tabTextSelected]}>
                {entry.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {user ? (
        tab === "published" ? (
          <HostRidesPanel uid={user.uid} />
        ) : (
          <JoinedRidesPanel uid={user.uid} />
        )
      ) : (
        <View style={styles.placeholder} testID="activity-signed-out" />
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.pill,
    padding: 4,
    gap: 4,
    marginBottom: spacing.lg,
  },
  tab: {
    flex: 1,
    borderRadius: radii.pill,
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  tabSelected: {
    backgroundColor: colors.ink,
  },
  tabText: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.inkSoft,
    textAlign: "center",
  },
  tabTextSelected: {
    color: colors.surface,
  },
  placeholder: {
    minHeight: 1,
    backgroundColor: colors.background,
  },
});
