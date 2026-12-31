import { useRouter } from "expo-router";

import { ROUTES } from "@/lib/routes";
import { StyleSheet, Text, View } from "react-native";

import { AuthHeading } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { TabScreen } from "@/components/TabScreen";
import { TabIcon } from "@/components/TabIcon";
import { colors, radii, spacing, typography } from "@/theme";

export default function ActivityRoute() {
  const router = useRouter();

  return (
    <TabScreen testID="activity-screen">
      <AuthHeading
        eyebrow="Your trips"
        title="Activity"
        subtitle="Bookings, ride requests and trip updates will live here."
      />

      <View style={styles.card} testID="activity-empty">
        <View style={styles.iconBadge}>
          <TabIcon name="activity" color={colors.primaryText} size={22} />
        </View>
        <Text style={styles.title}>No activity yet</Text>
        <Text style={styles.body}>
          When you book a seat, publish a ride or receive a trip update, it will show up here so you
          can keep track of every journey.
        </Text>
        <Button
          label="Find a ride"
          variant="secondary"
          onPress={() => router.navigate(ROUTES.root)}
          testID="activity-find-ride-button"
        />
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.md,
  },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  body: {
    ...typography.caption,
    textAlign: "center",
    maxWidth: 360,
  },
});
