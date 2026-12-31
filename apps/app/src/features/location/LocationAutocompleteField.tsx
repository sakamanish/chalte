import type { PlaceLocation } from "@chalte/types";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { TextField } from "@/components/TextField";
import { colors, spacing, typography } from "@/theme";

import {
  formatCoordinates,
  showsSuggestionPanel,
  type AutocompleteState,
} from "./autocompleteCore";
import { endpointLabel, type EndpointField } from "./selectionCore";
import { SuggestionList } from "./SuggestionList";

interface LocationAutocompleteFieldProps {
  field: EndpointField;
  label: string;
  placeholder: string;
  value: string;
  selected: PlaceLocation | null;
  active: boolean;
  autocomplete: AutocompleteState;
  error?: string | null;
  returnKeyType: "next" | "done";
  onChangeText: (text: string) => void;
  onFocus: () => void;
  onClear: () => void;
  onSelect: (place: PlaceLocation) => void;
  onRetry: () => void;
  onSubmitEditing?: () => void;
}

/**
 * One Home search field with its inline suggestion panel. The panel opens
 * directly under this input while it is the active field, so results are never
 * covered by later fields or the keyboard on a phone.
 */
export function LocationAutocompleteField({
  field,
  label,
  placeholder,
  value,
  selected,
  active,
  autocomplete,
  error,
  returnKeyType,
  onChangeText,
  onFocus,
  onClear,
  onSelect,
  onRetry,
  onSubmitEditing,
}: LocationAutocompleteFieldProps) {
  const panelOpen = active && showsSuggestionPanel(autocomplete);

  return (
    <View style={styles.wrapper}>
      <View style={styles.inputRow}>
        <View style={styles.inputGrow}>
          <TextField
            label={label}
            placeholder={placeholder}
            value={value}
            onChangeText={onChangeText}
            onFocus={onFocus}
            onSubmitEditing={onSubmitEditing}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType={returnKeyType}
            error={error}
            testID={field === "origin" ? "from-city-input" : "to-city-input"}
          />
        </View>
        {value.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${endpointLabel(field).toLowerCase()} location`}
            onPress={onClear}
            testID={`${field}-clear`}
            style={({ pressed }) => [styles.clearButton, pressed && styles.clearButtonPressed]}
          >
            <Text style={styles.clearGlyph}>×</Text>
          </Pressable>
        ) : null}
      </View>

      {selected ? (
        <Text style={styles.selectedNote} testID={`${field}-coordinates`}>
          Selected · {formatCoordinates(selected)}
        </Text>
      ) : null}

      {panelOpen ? (
        <SuggestionList
          field={field}
          query={value}
          state={autocomplete}
          onSelect={onSelect}
          onRetry={onRetry}
          testID={`${field}-suggestions`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
  },
  inputGrow: {
    flex: 1,
    minWidth: 0,
  },
  clearButton: {
    width: 36,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
  },
  clearButtonPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  clearGlyph: {
    fontSize: 24,
    lineHeight: 26,
    fontWeight: "600",
    color: colors.muted,
  },
  selectedNote: {
    ...typography.caption,
    color: colors.successText,
    paddingHorizontal: spacing.xs,
  },
});
