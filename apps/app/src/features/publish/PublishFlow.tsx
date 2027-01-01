import type { PlaceLocation, RideRecord } from "@chalte/types";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { NoticeBanner } from "@/components/NoticeBanner";
import type { AuthResult } from "@/features/auth/authService";
import { colors, radii, spacing } from "@/theme";

import {
  PUBLISH_STEPS,
  RIDE_MAX_SEATS,
  RIDE_MIN_SEATS,
  firstInvalidStep,
  formatDeparture,
  formatRupees,
  formatDistanceKm,
  localIsoDate,
  parseWholeNumber,
  suggestContributionForDistance,
  validateDraft,
  validateStep,
  type PublishErrors,
  type RideDraft,
  type RideVehicleDetails,
} from "../rides/rideCore";
import { publishRide } from "../rides/rideService";
import { getRoutingProvider, type RoutingProvider } from "../rides/routing";
import { DetailsStep, type RouteDistanceState } from "./DetailsStep";
import { ReviewStep } from "./ReviewStep";
import { RouteStep } from "./RouteStep";
import { StepIndicator } from "./StepIndicator";
import { VehicleStep } from "./VehicleStep";

export interface PublishVehicleSeed {
  make: string;
  model: string;
  registrationNumber: string;
  passengerSeats: number;
}

interface PublishFlowProps {
  uid: string;
  hostName?: string | null;
  vehicleSeed: PublishVehicleSeed;
  /** Pre-selected route; used only by the dev preview to seed the form. */
  initialPlaces?: { origin: PlaceLocation; destination: PlaceLocation };
  testID?: string;
  /** Defaults to the real Firestore publish; overridden only by the dev preview. */
  onSubmit?: (input: {
    uid: string;
    driverName?: string | null;
    draft: RideDraft;
  }) => Promise<AuthResult<RideRecord>>;
  /** Defaults to the configured routing provider; overridden only by the dev preview. */
  routing?: RoutingProvider;
  onViewRide?: (ride: RideRecord) => void;
}

const REVIEW_STEP = PUBLISH_STEPS.length - 1;

function initialDraft(
  seed: PublishVehicleSeed,
  places?: { origin: PlaceLocation; destination: PlaceLocation },
): RideDraft {
  const seats = Number.isFinite(seed.passengerSeats)
    ? Math.min(RIDE_MAX_SEATS, Math.max(RIDE_MIN_SEATS, Math.trunc(seed.passengerSeats)))
    : RIDE_MIN_SEATS;
  return {
    origin: places?.origin ?? null,
    destination: places?.destination ?? null,
    vehicle: {
      type: "",
      make: seed.make ?? "",
      model: seed.model ?? "",
      registrationNumber: seed.registrationNumber ?? "",
    },
    date: localIsoDate(new Date()),
    time: "",
    seats,
    contribution: Number.NaN,
    notes: "",
  };
}

export function PublishFlow({
  uid,
  hostName,
  vehicleSeed,
  initialPlaces,
  testID = "publish-flow",
  onSubmit = publishRide,
  routing,
  onViewRide,
}: PublishFlowProps) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<RideDraft>(() => initialDraft(vehicleSeed, initialPlaces));
  const [contributionText, setContributionText] = useState("");
  const [errors, setErrors] = useState<PublishErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ title: string; message: string } | null>(null);
  const [published, setPublished] = useState<RideRecord | null>(null);
  const [routeResult, setRouteResult] = useState<{
    key: string;
    state: RouteDistanceState;
  } | null>(null);
  const [contributionEdited, setContributionEdited] = useState(false);
  const inFlightRef = useRef(false);

  const { origin, destination } = draft;
  const routeKey =
    origin && destination
      ? `${origin.latitude},${origin.longitude}|${destination.latitude},${destination.longitude}`
      : null;

  useEffect(() => {
    if (!origin || !destination || !routeKey) return;
    const controller = new AbortController();
    let active = true;
    (routing ?? getRoutingProvider())
      .getRouteDistance(origin, destination, controller.signal)
      .then(
        (route) => {
          if (active) {
            setRouteResult({
              key: routeKey,
              state: { status: "ready", km: route.distanceMeters / 1000 },
            });
          }
        },
        (error: unknown) => {
          if (!active) return;
          if (error instanceof Error && error.name === "AbortError") return;
          setRouteResult({
            key: routeKey,
            state: {
              status: "unavailable",
              message:
                error instanceof Error && error.message
                  ? error.message
                  : "Couldn't calculate the road distance. Enter the contribution yourself.",
            },
          });
        },
      );
    return () => {
      active = false;
      controller.abort();
    };
  }, [origin, destination, routeKey, routing]);

  const distance: RouteDistanceState =
    routeKey === null
      ? { status: "idle" }
      : routeResult?.key === routeKey
        ? routeResult.state
        : { status: "loading" };

  const suggested = distance.status === "ready" ? suggestContributionForDistance(distance.km) : null;
  // The suggestion fills the amount until the member types their own value.
  const effectiveDraft: RideDraft =
    suggested !== null && !contributionEdited ? { ...draft, contribution: suggested } : draft;
  const shownContributionText = contributionEdited
    ? contributionText
    : suggested !== null
      ? String(suggested)
      : contributionText;

  const patchDraft = (patch: Partial<RideDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setSubmitError(null);
  };

  const clearError = (...fields: (keyof PublishErrors)[]) => {
    setErrors((current) => {
      if (!fields.some((field) => current[field])) return current;
      const next = { ...current };
      for (const field of fields) delete next[field];
      return next;
    });
  };

  const useSuggested = () => {
    if (suggested === null) return;
    setContributionEdited(false);
    setContributionText("");
    clearError("contribution");
  };

  const goNext = () => {
    const key = PUBLISH_STEPS[step].key;
    const stepErrors = validateStep(key, effectiveDraft, new Date());
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setStep(step + 1);
  };

  const goBack = () => {
    if (step === 0) return;
    setErrors({});
    setSubmitError(null);
    setStep(step - 1);
  };

  const publish = async () => {
    if (inFlightRef.current) return;
    const allErrors = validateDraft(effectiveDraft, new Date());
    const invalidIndex = firstInvalidStep(allErrors);
    if (invalidIndex !== null) {
      setErrors(allErrors);
      setStep(invalidIndex);
      setSubmitError({
        title: "Check your ride details",
        message: "Some details are missing or invalid. Fix the highlighted fields and try again.",
      });
      return;
    }
    inFlightRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await onSubmit({ uid, driverName: hostName ?? null, draft: effectiveDraft });
      if (result.ok) {
        setPublished(result.data);
        setDraft(initialDraft(vehicleSeed, initialPlaces));
        setContributionText("");
        setContributionEdited(false);
        setErrors({});
        setStep(0);
      } else {
        setSubmitError({ title: result.title, message: result.message });
      }
    } catch {
      setSubmitError({
        title: "Couldn't publish this ride",
        message: "Something went wrong. Please try again.",
      });
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  if (published) {
    return (
      <SuccessPanel
        ride={published}
        hostName={hostName}
        onViewRide={onViewRide}
        onPublishAnother={() => {
          setPublished(null);
          setSubmitError(null);
        }}
      />
    );
  }

  const vehicle: RideVehicleDetails = draft.vehicle;

  return (
    <View style={styles.wrapper} testID={testID}>
      <StepIndicator current={step} />

      {submitError ? (
        <View testID="publish-error-banner">
          <NoticeBanner tone="error" title={submitError.title} message={submitError.message} />
        </View>
      ) : null}

      {step === 0 ? (
        <RouteStep
          origin={draft.origin}
          destination={draft.destination}
          distanceLabel={
            distance.status === "ready"
              ? formatDistanceKm(distance.km)
              : distance.status === "loading"
                ? "Calculating route distance…"
                : null
          }
          errors={{ origin: errors.origin, destination: errors.destination }}
          onOriginChange={(origin) => {
            patchDraft({ origin });
            clearError("origin", "destination");
          }}
          onDestinationChange={(destination) => {
            patchDraft({ destination });
            clearError("destination");
          }}
        />
      ) : null}

      {step === 1 ? (
        <VehicleStep
          vehicle={vehicle}
          errors={errors}
          onChange={(next) => {
            patchDraft({ vehicle: next });
            clearError("vehicleType", "vehicleMake", "vehicleModel", "registrationNumber");
          }}
        />
      ) : null}

      {step === 2 ? (
        <DetailsStep
          date={draft.date}
          time={draft.time}
          seats={draft.seats}
          contributionText={shownContributionText}
          notes={draft.notes}
          errors={errors}
          distance={distance}
          suggested={suggested}
          contributionEdited={contributionEdited}
          onUseSuggested={useSuggested}
          onChange={(patch) => {
            if (patch.contributionText !== undefined) setContributionEdited(true);
            const next: Partial<RideDraft> = {};
            if (patch.date !== undefined) next.date = patch.date;
            if (patch.time !== undefined) next.time = patch.time;
            if (patch.seats !== undefined) next.seats = patch.seats;
            if (patch.notes !== undefined) next.notes = patch.notes;
            if (patch.contributionText !== undefined) {
              setContributionText(patch.contributionText);
              next.contribution = parseWholeNumber(patch.contributionText);
            }
            patchDraft(next);
            clearError("date", "time", "seats", "contribution", "notes");
          }}
        />
      ) : null}

      {step === REVIEW_STEP ? <ReviewStep draft={effectiveDraft} hostName={hostName} /> : null}

      <View style={styles.actions}>
        {step === REVIEW_STEP ? (
          <Button
            label="Publish ride"
            onPress={publish}
            loading={submitting}
            disabled={submitting}
            testID="publish-submit"
          />
        ) : (
          <Button label="Continue" onPress={goNext} testID="publish-continue" />
        )}
        {step > 0 ? (
          <Button
            label="Back"
            variant="secondary"
            onPress={goBack}
            disabled={submitting}
            testID="publish-back"
          />
        ) : null}
      </View>
    </View>
  );
}

function SuccessPanel({
  ride,
  hostName,
  onViewRide,
  onPublishAnother,
}: {
  ride: RideRecord;
  hostName?: string | null;
  onViewRide?: (ride: RideRecord) => void;
  onPublishAnother: () => void;
}) {
  return (
    <View style={styles.successContent} testID="publish-success">
      <View style={styles.successBadge}>
        <Text style={styles.successBadgeText}>✓</Text>
      </View>
      <Text style={styles.successTitle} testID="publish-success-title">
        Your ride is live
      </Text>
      <Text style={styles.successMessage}>
        Co-travellers searching this route on that date can now find your ride.
      </Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryRoute} testID="publish-success-route">
          {ride.origin.city} → {ride.destination.city}
        </Text>
        <Text style={styles.summaryLine} testID="publish-success-departure">
          {formatDeparture(ride.departureAt)}
        </Text>
        <Text style={styles.summaryLine} testID="publish-success-contribution">
          {ride.seatsAvailable} {ride.seatsAvailable === 1 ? "seat" : "seats"} ·{" "}
          {formatRupees(ride.expensePerSeat)} contribution per seat
        </Text>
        {ride.vehicleSummary ? <Text style={styles.summaryLine}>{ride.vehicleSummary}</Text> : null}
        {hostName ? <Text style={styles.summaryMuted}>Hosted by {hostName}</Text> : null}
      </View>

      <View style={styles.actions}>
        {onViewRide ? (
          <Button
            label="See it in search"
            onPress={() => onViewRide(ride)}
            testID="publish-success-view"
          />
        ) : null}
        <Button
          label="Publish another ride"
          variant={onViewRide ? "secondary" : "primary"}
          onPress={onPublishAnother}
          testID="publish-again"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.lg,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  successContent: {
    gap: spacing.md,
    paddingVertical: spacing.lg,
    alignItems: "stretch",
  },
  successBadge: {
    alignSelf: "center",
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  successBadgeText: {
    fontSize: 26,
    fontWeight: "700",
    color: colors.primary,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.ink,
    textAlign: "center",
  },
  successMessage: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkSoft,
    textAlign: "center",
  },
  summaryCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.xs,
  },
  summaryRoute: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.ink,
  },
  summaryLine: {
    fontSize: 14,
    color: colors.inkSoft,
  },
  summaryMuted: {
    fontSize: 13,
    color: colors.muted,
  },
});
