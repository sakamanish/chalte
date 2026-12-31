import type { RideRecord } from "@chalte/types";
import { StyleSheet, Text, View } from "react-native";

import { colors, radii, spacing, typography } from "@/theme";

import { formatDeparture, formatRupees } from "./rideCore";

interface RideResultCardProps {
  ride: RideRecord;
  isOwnRide?: boolean;
}

export function RideResultCard({ ride, isOwnRide = false }: RideResultCardProps) {
  const seatsLeft = ride.seatsAvailable;
  return (
    <View style={styles.card} testID={`ride-result-${ride.id}`}>
      <View style={styles.topRow}>
        <Text style={styles.route} testID={`ride-result-route-${ride.id}`}>
          {ride.origin.city} → {ride.destination.city}
        </Text>
        <Text style={styles.price} testID={`ride-result-price-${ride.id}`}>
          {formatRupees(ride.expensePerSeat)}
          <Text style={styles.priceUnit}> / seat</Text>
        </Text>
      </View>

      <Text style={styles.departure} testID={`ride-result-departure-${ride.id}`}>
        {formatDeparture(ride.departureAt)}
      </Text>

      <View style={styles.metaRow}>
        <Text style={styles.meta}>
          {seatsLeft} {seatsLeft === 1 ? "seat" : "seats"} left
        </Text>
        {ride.vehicleSummary ? (
          <Text style={styles.meta} numberOfLines={1}>
            {ride.vehicleSummary}
          </Text>
        ) : null}
      </View>

      <Text style={styles.host} testID={`ride-result-host-${ride.id}`}>
        {isOwnRide ? "Your ride" : ride.driverName ? `Hosted by ${ride.driverName}` : "Verified ride host"}
      </Text>

      {ride.notes ? (
        <Text style={styles.notes} numberOfLines={3}>
          {ride.notes}
        </Text>
      ) : null}
    </View>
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
  host: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkSoft,
  },
  notes: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
});
