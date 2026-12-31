import { Pressable, StyleSheet, Text, View } from "react-native";

import { TextField } from "@/components/TextField";
import { colors, radii, spacing } from "@/theme";

import {
  VEHICLE_TYPES,
  type PublishErrors,
  type RideVehicleDetails,
  type VehicleType,
} from "../rides/rideCore";

interface VehicleStepProps {
  vehicle: RideVehicleDetails;
  errors: PublishErrors;
  onChange: (vehicle: RideVehicleDetails) => void;
}

export function VehicleStep({ vehicle, errors, onChange }: VehicleStepProps) {
  const update = (patch: Partial<RideVehicleDetails>) => onChange({ ...vehicle, ...patch });

  return (
    <View style={styles.wrapper}>
      <Text style={styles.intro}>
        These details come from your ride host application. They are used for this ride only —
        change them here if you are driving a different vehicle.
      </Text>

      <View style={styles.fieldGroup}>
        <Text style={styles.groupLabel}>Vehicle type</Text>
        <View style={styles.chipsRow}>
          {VEHICLE_TYPES.map((type: VehicleType) => {
            const selected = vehicle.type === type;
            return (
              <Pressable
                key={type}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => update({ type })}
                style={({ pressed }) => [
                  styles.chip,
                  selected && styles.chipSelected,
                  pressed && styles.chipPressed,
                ]}
                testID={`publish-vehicle-type-${type.toLowerCase()}`}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{type}</Text>
              </Pressable>
            );
          })}
        </View>
        {errors.vehicleType ? (
          <Text style={styles.errorText} testID="publish-vehicle-type-error">
            {errors.vehicleType}
          </Text>
        ) : null}
      </View>

      <TextField
        label="Make"
        placeholder="e.g. Maruti Suzuki"
        value={vehicle.make}
        onChangeText={(make) => update({ make })}
        autoCapitalize="words"
        autoCorrect={false}
        error={errors.vehicleMake ?? null}
        testID="publish-vehicle-make"
      />
      <TextField
        label="Model"
        placeholder="e.g. Ertiga"
        value={vehicle.model}
        onChangeText={(model) => update({ model })}
        autoCapitalize="words"
        autoCorrect={false}
        error={errors.vehicleModel ?? null}
        testID="publish-vehicle-model"
      />
      <TextField
        label="Registration number"
        placeholder="e.g. MH12AB1234"
        value={vehicle.registrationNumber}
        onChangeText={(registrationNumber) => update({ registrationNumber })}
        autoCapitalize="characters"
        autoCorrect={false}
        error={errors.registrationNumber ?? null}
        hint="Shown to co-travellers so they can find your vehicle."
        testID="publish-vehicle-registration"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.md,
  },
  intro: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  groupLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceMuted,
  },
  chipPressed: {
    opacity: 0.8,
  },
  chipText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.inkSoft,
  },
  chipTextSelected: {
    color: colors.ink,
  },
  errorText: {
    fontSize: 12,
    color: colors.error,
  },
});
