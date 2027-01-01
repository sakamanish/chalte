import type { PlaceLocation } from "@chalte/types";
import { useFocusEffect, useRouter } from "expo-router";

import { encodePlaceParam } from "@/features/location/selectionCore";
import { ROUTES } from "@/lib/routes";
import { useCallback, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { AuthHeading } from "@/components/AuthScaffold";
import { BrandMark } from "@/components/BrandMark";
import { TabScreen } from "@/components/TabScreen";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { PublishRideCard } from "@/features/home/PublishRideCard";
import { RecentSearchesCard } from "@/features/home/RecentSearchesCard";
import {
  MAX_PASSENGERS,
  MIN_PASSENGERS,
  SearchCard,
  type RideSearch,
} from "@/features/home/SearchCard";
import { UpcomingRidesCard } from "@/features/home/UpcomingRidesCard";
import {
  clearRecentSearches,
  loadRecentSearches,
  MAX_RECENT_SEARCHES,
  saveRecentSearch,
  type RecentSearch,
} from "@/features/search/recentSearches";
import { colors, spacing, typography } from "@/theme";

interface HomeScreenProps {
  uid: string;
  displayName: string;
  photoURL?: string | null;
  verified?: boolean;
}

function sameSearch(a: RideSearch, b: RideSearch) {
  return (
    a.from.toLowerCase() === b.from.toLowerCase() &&
    a.to.toLowerCase() === b.to.toLowerCase() &&
    a.date === b.date &&
    a.seats === b.seats
  );
}

export function HomeScreen({ uid, displayName, photoURL, verified = false }: HomeScreenProps) {
  const router = useRouter();
  const [recentSearches, setRecentSearches] = useState<RecentSearch[]>([]);

  const firstName = displayName.trim().split(/\s+/)[0] ?? "";
  const initial = (firstName || "C").charAt(0).toUpperCase();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadRecentSearches(uid).then((items) => {
        if (active) {
          setRecentSearches(items);
        }
      });
      return () => {
        active = false;
      };
    }, [uid]),
  );

  const openSearch = (search: RideSearch) => {
    router.push({
      pathname: ROUTES.search,
      params: {
        from: search.from,
        to: search.to,
        date: search.date,
        seats: String(Math.min(MAX_PASSENGERS, Math.max(MIN_PASSENGERS, search.seats))),
        ...(search.origin ? { origin: encodePlaceParam(search.origin) } : {}),
        ...(search.destination ? { destination: encodePlaceParam(search.destination) } : {}),
      },
    });
  };

  const handleSearch = (search: RideSearch) => {
    setRecentSearches((current) =>
      [search, ...current.filter((item) => !sameSearch(item, search))].slice(
        0,
        MAX_RECENT_SEARCHES,
      ),
    );
    saveRecentSearch(uid, search).then(setRecentSearches);
    openSearch(search);
  };

  const handleViewMap = (origin: PlaceLocation, destination: PlaceLocation) => {
    router.push({
      pathname: ROUTES.map,
      params: {
        origin: encodePlaceParam(origin),
        destination: encodePlaceParam(destination),
      },
    });
  };

  const handleRecentSelect = (search: RecentSearch) => {
    saveRecentSearch(uid, search).then(setRecentSearches);
    openSearch(search);
  };

  const handleClearRecent = () => {
    setRecentSearches([]);
    clearRecentSearches(uid);
  };

  return (
    <TabScreen testID="home-screen">
      <View style={styles.topRow}>
        <BrandMark size={34} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          onPress={() => router.push(ROUTES.profile)}
          testID="home-profile-button"
          style={({ pressed }) => [styles.avatarButton, pressed && styles.avatarPressed]}
        >
          {photoURL ? (
            <Image source={{ uri: photoURL }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarInitial}>{initial}</Text>
          )}
        </Pressable>
      </View>

      <AuthHeading
        eyebrow="Intercity carpooling"
        title={`Namaste, ${firstName}`}
        subtitle="Where are you headed next? Search a route or share your own ride."
      />
      {verified ? <VerifiedBadge testID="home-verified-badge" /> : null}

      <SearchCard onSearch={handleSearch} onViewMap={handleViewMap} />

      <PublishRideCard onPress={() => router.push(ROUTES.publish)} />

      <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Upcoming rides
        </Text>
        <UpcomingRidesCard />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Recent searches
        </Text>
        <RecentSearchesCard
          searches={recentSearches}
          onSelect={handleRecentSelect}
          onClear={handleClearRecent}
        />
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  avatarButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primarySoft,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarPressed: {
    opacity: 0.85,
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitial: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.primaryText,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.2,
  },
  sectionCaption: typography.caption,
});
