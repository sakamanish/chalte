import { Pressable, StyleSheet, Text, View } from "react-native";

import { TabIcon } from "@/components/TabIcon";
import { describeTravelDate } from "@/features/search/searchDates";
import type { RecentSearch } from "@/features/search/recentSearches";
import { colors, radii, spacing, typography } from "@/theme";

interface RecentSearchesCardProps {
  searches: RecentSearch[];
  onSelect: (search: RecentSearch) => void;
  onClear: () => void;
}

export function RecentSearchesCard({ searches, onSelect, onClear }: RecentSearchesCardProps) {
  if (searches.length === 0) {
    return (
      <View style={styles.card} testID="recent-searches-empty">
        <View style={styles.emptyRow}>
          <View style={styles.iconBadge}>
            <TabIcon name="search" color={colors.muted} size={18} />
          </View>
          <View style={styles.emptyCopy}>
            <Text style={styles.emptyTitle}>No recent searches yet</Text>
            <Text style={styles.body}>
              The routes you search will be saved here so you can pick up where you left off.
            </Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card} testID="recent-searches-list">
      {searches.map((search, index) => (
        <Pressable
          key={`${search.from}-${search.to}-${search.date}-${search.seats}-${index}`}
          accessibilityRole="button"
          accessibilityLabel={`Search again: ${search.from} to ${search.to}, ${describeTravelDate(search.date)}, ${search.seats} ${search.seats === 1 ? "passenger" : "passengers"}`}
          onPress={() => onSelect(search)}
          testID={`recent-search-${index}`}
          style={({ pressed }) => [
            styles.row,
            index > 0 && styles.rowDivider,
            pressed && styles.rowPressed,
          ]}
        >
          <View style={styles.iconBadge}>
            <TabIcon name="search" color={colors.primaryText} size={18} />
          </View>
          <View style={styles.rowCopy}>
            <Text style={styles.route} numberOfLines={1}>
              {search.from} → {search.to}
            </Text>
            <Text style={styles.meta}>
              {describeTravelDate(search.date)} · {search.seats}{" "}
              {search.seats === 1 ? "passenger" : "passengers"}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Clear recent searches"
        onPress={onClear}
        testID="clear-recent-searches"
        style={({ pressed }) => [styles.clearButton, pressed && styles.rowPressed]}
      >
        <Text style={styles.clearLabel}>Clear recent searches</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  emptyRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    padding: spacing.lg,
  },
  emptyCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  body: {
    ...typography.caption,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  route: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  meta: {
    ...typography.caption,
  },
  chevron: {
    fontSize: 22,
    lineHeight: 24,
    color: colors.muted,
  },
  clearButton: {
    alignItems: "center",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  clearLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primaryText,
  },
});
