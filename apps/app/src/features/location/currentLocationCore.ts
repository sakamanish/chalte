import type { PlaceLocation } from "@chalte/types";

export type DeviceLocationErrorCode = "permission_denied" | "unavailable" | "timeout" | "unreachable" | "busy";

export const DEVICE_LOCATION_ERROR_MESSAGES: Record<DeviceLocationErrorCode, string> = {
  permission_denied: "Location permission is off. Allow it in your phone's settings to use this.",
  unavailable: "Couldn't get your location. Make sure location services are on and try again.",
  timeout: "Getting your location took too long. Try again, ideally outdoors.",
  unreachable: "Couldn't look up the address for your location. Check your connection and try again.",
  busy: "The address lookup service is busy right now. Wait a moment and try again.",
};

export interface DeviceFix {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

export function isValidFix(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

interface ReverseAddress {
  suburb?: unknown;
  neighbourhood?: unknown;
  city?: unknown;
  town?: unknown;
  village?: unknown;
  state?: unknown;
}

interface ReversePayload {
  display_name?: unknown;
  name?: unknown;
  address?: ReverseAddress;
}

function trimText(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/** Compact, human place entry from a reverse-geocoded GPS fix. */
export function placeFromReverseGeocode(
  payload: unknown,
  fix: { latitude: number; longitude: number },
): PlaceLocation | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as ReversePayload;
  const address = data.address ?? {};
  const label =
    trimText(data.name) ??
    trimText(address.suburb) ??
    trimText(address.neighbourhood) ??
    trimText(address.city) ??
    trimText(address.town) ??
    trimText(address.village);
  if (!label) return null;
  const area = trimText(address.city) ?? trimText(address.town) ?? trimText(address.village);
  const region = trimText(address.state);
  const parts = [area, region].filter((value): value is string => value !== null);
  return {
    id: `gps-${fix.latitude.toFixed(5)},${fix.longitude.toFixed(5)}`,
    name: label,
    address: parts.length > 0 ? parts.join(", ") : "Current location",
    latitude: fix.latitude,
    longitude: fix.longitude,
    source: "gps",
  };
}

/** Accuracy check: refuse fixes too imprecise to place on a street. */
export const MAX_ACCEPTABLE_ACCURACY_M = 500;

export function isAccuracyAcceptable(fix: DeviceFix): boolean {
  return fix.accuracy === null || fix.accuracy <= MAX_ACCEPTABLE_ACCURACY_M;
}
