import type { RidePlace, RideRecord } from "@chalte/types";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { VerifiedBadge } from "@/components/VerifiedBadge";
import { colors, radii, spacing, typography } from "@/theme";

import { formatDeparture, formatRupees } from "./rideCore";

/** The published place name plus its address when the address adds detail. */
function formatPlaceAddress(place: RidePlace): string {
  const name = place.name?.trim() ?? "";
  const address = place.address?.trim() ?? "";
  if (!address || address.toLowerCase() === name.toLowerCase()) {
    return name || address;
  }
  return name ? `${name}, ${address}` : address;
}

interface RideResultCardProps {
  ride: RideRecord;
  isOwnRide?: boolean;
  onPress?: () => void;
}

export function RideResultCard({ ride, isOwnRide = false, onPress }: RideResultCardProps) {
  const seatsLeft = ride.seatsAvailable;
  const hostLabel = isOwnRide
    ? "Your ride"
    : ride.driverName
      ? `Hosted by ${ride.driverName}`
      : "Chalte ride host";
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && onPress ? styles.cardPressed : null]}
      testID={`ride-result-${ride.id}`}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${ride.origin.city} to ${ride.destination.city}, ${formatDeparture(ride.departureAt)}, ${formatRupees(ride.expensePerSeat)} per seat`}
    >
      <View style={styles.topRow}>
        <Text style={styles.route} testID={`ride-result-route-${ride.id}`}>
          {ride.origin.city} → {ride.destination.city}
        </Text>
        <Text style={styles.price} testID={`ride-result-price-${ride.id}`}>
          {formatRupees(ride.expensePerSeat)}
          <Text style={styles.priceUnit}> / seat</Text>
        </Text>
      </View>

      <Text style={styles.pickup} numberOfLines={2} testID={`ride-result-pickup-${ride.id}`}>
        Pickup: {formatPlaceAddress(ride.origin)}
      </Text>
      <Text style={styles.pickup} numberOfLines={2} testID={`ride-result-dropoff-${ride.id}`}>
        Drop-off: {formatPlaceAddress(ride.destination)}
      </Text>

      <Text style={styles.departure} testID={`ride-result-departure-${ride.id}`}>
        {formatDeparture(ride.departureAt)}
      </Text>

      <View style={styles.metaRow}>
        <Text style={styles.meta} testID={`ride-result-seats-${ride.id}`}>
          {seatsLeft} {seatsLeft === 1 ? "seat" : "seats"} left
        </Text>
        {ride.vehicleSummary ? (
          <Text style={styles.meta} numberOfLines={1} testID={`ride-result-vehicle-${ride.id}`}>
            {ride.vehicleSummary}
          </Text>
        ) : null}
      </View>

      <View style={styles.hostRow}>
        <Text style={styles.host} testID={`ride-result-host-${ride.id}`}>
          {hostLabel}
        </Text>
        {ride.driverVerified ? (
          <VerifiedBadge testID={`ride-result-verified-${ride.id}`} />
        ) : (
          <Text style={styles.unverified} testID={`ride-result-verification-${ride.id}`}>
            Host verification not recorded
          </Text>
        )}
      </View>

      {ride.notes ? (
        <Text style={styles.notes} numberOfLines={3}>
          {ride.notes}
        </Text>
      ) : null}

      {onPress ? (
        <Text style={styles.detailsLink} testID={`ride-result-open-${ride.id}`}>
          View ride details →
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardPressed: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.borderStrong,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: spacing.sm,
  },
  route: {
    flex: 1,
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  pickup: {
    fontSize: 13,
    color: colors.inkSoft,
  },
  price: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  priceUnit: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  departure: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.inkSoft,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  meta: {
    ...typography.caption,
    flexShrink: 1,
  },
  hostRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: 2,
  },
  host: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  unverified: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  notes: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
  detailsLink: {
    marginTop: spacing.xs,
    fontSize: 13,
    fontWeight: "800",
    color: colors.primaryText,
  },
});
