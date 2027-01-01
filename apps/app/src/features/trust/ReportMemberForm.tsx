import type { ReportCategory } from "@chalte/types";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import { TextField } from "@/components/TextField";
import { colors, radii, spacing, typography } from "@/theme";

import {
  MAX_REPORT_DESCRIPTION_LENGTH,
  REPORT_CATEGORY_OPTIONS,
  cleanReviewText,
} from "./trustCore";
import { reportMember } from "./trustService";

/**
 * Inline "Report this member" form: pick a category, optionally describe what
 * happened, and submit. The report is private to admins and the reporter.
 */
export function ReportMemberForm({
  reportedId,
  reportedName,
  rideId,
}: {
  reportedId: string;
  reportedName: string;
  rideId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    return (
      <NoticeBanner
        tone="success"
        title="Report submitted"
        message="Our safety team will review it. Reports are private and not shown to the member."
        testID="report-member-success"
      />
    );
  }

  if (!open) {
    return (
      <Button
        label={`Report ${reportedName}`}
        variant="secondary"
        onPress={() => setOpen(true)}
        testID="report-member-open"
      />
    );
  }

  const handleSubmit = async () => {
    if (!category || busy) return;
    setBusy(true);
    setError(null);
    const result = await reportMember({
      reportedId,
      category,
      description: cleanReviewText(description, MAX_REPORT_DESCRIPTION_LENGTH),
      ...(rideId ? { rideId } : {}),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSubmitted(true);
  };

  return (
    <View style={styles.card} testID="report-member-form">
      <Text style={styles.title}>Report {reportedName}</Text>
      <Text style={typography.caption}>What happened? Choose the closest reason.</Text>
      <View style={styles.chips}>
        {REPORT_CATEGORY_OPTIONS.map((option) => {
          const selected = category === option.value;
          return (
            <Pressable
              key={option.value}
              testID={`report-category-${option.value}`}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ selected, disabled: busy }}
              disabled={busy}
              onPress={() => setCategory(option.value)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <TextField
        label="Details (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="Tell us briefly what happened."
        maxLength={MAX_REPORT_DESCRIPTION_LENGTH}
        multiline
        editable={!busy}
        testID="report-member-description"
      />
      {error ? (
        <NoticeBanner
          tone="error"
          title="Couldn't submit report"
          message={error}
          testID="report-member-error"
        />
      ) : null}
      <View style={styles.actions}>
        <Button
          label={category ? "Submit report" : "Choose a reason"}
          onPress={() => void handleSubmit()}
          disabled={!category || busy}
          loading={busy}
          testID="report-member-submit"
        />
        <Button
          label="Cancel"
          variant="ghost"
          onPress={() => setOpen(false)}
          disabled={busy}
          testID="report-member-cancel"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.inkSoft,
  },
  chipLabelSelected: {
    color: colors.primaryText,
    fontWeight: "800",
  },
  actions: {
    gap: spacing.sm,
  },
});
