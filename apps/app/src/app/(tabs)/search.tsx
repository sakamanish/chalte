import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { AuthHeading } from "@/components/AuthScaffold";
import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { TabScreen } from "@/components/TabScreen";
import { TabIcon } from "@/components/TabIcon";
import { describeTravelDate } from "@/features/search/searchDates";
import { colors, radii, spacing, typography } from "@/theme";

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

export default function SearchRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    from?: string | string[];
    to?: string | string[];
    date?: string | string[];
    seats?: string | string[];
  }>();

  const from = firstParam(params.from)?.trim() ?? "";
  const to = firstParam(params.to)?.trim() ?? "";
  const date = firstParam(params.date) ?? "";
  const seatsValue = Number(firstParam(params.seats));
  const seats = Number.isFinite(seatsValue) && seatsValue > 0 ? Math.round(seatsValue) : null;
  const hasSearch = Boolean(from && to && date);

  return (
    <TabScreen testID="search-screen">
      <AuthHeading
        eyebrow="Find a ride"
        title="Search rides"
        subtitle="Compare intercity rides that match your route and travel date."
      />

      {hasSearch ? (
        <View style={styles.summaryCard} testID="search-summary">
          <View style={styles.summaryIcon}>
            <TabIcon name="search" color={colors.primaryText} size={20} />
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryRoute}>
              {from} → {to}
            </Text>
            <Text style={styles.summaryMeta}>
              {describeTravelDate(date)}
              {seats ? ` · ${seats} ${seats === 1 ? "passenger" : "passengers"}` : ""}
            </Text>
          </View>
        </View>
      ) : null}

      <NoticeBanner
        tone="info"
        title="Ride search is coming soon"
        message={
          hasSearch
            ? "Your route is saved for when search goes live. Matching rides will appear here in a later update — nothing is shown yet."
            : "Soon you'll be able to enter a route and see drivers heading your way. Start from the search box on Home."
        }
        testID="search-coming-soon"
      />

      <Button
        label="Back to home"
        variant="secondary"
        onPress={() => router.navigate("/home")}
        testID="search-go-home-button"
      />
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryCopy: {
    flex: 1,
    gap: 2,
  },
  summaryRoute: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  summaryMeta: {
    ...typography.caption,
  },
});
