import type { PlaceLocation } from "@chalte/types";
import * as ExpoLocation from "expo-location";
import { Platform } from "react-native";

import {
  DEVICE_LOCATION_ERROR_MESSAGES,
  isAccuracyAcceptable,
  isValidFix,
  placeFromReverseGeocode,
  type DeviceFix,
  type DeviceLocationErrorCode,
} from "./currentLocationCore";

export class DeviceLocationError extends Error {
  readonly code: DeviceLocationErrorCode;

  constructor(code: DeviceLocationErrorCode) {
    super(DEVICE_LOCATION_ERROR_MESSAGES[code]);
    this.name = "DeviceLocationError";
    this.code = code;
  }
}

const FIX_TIMEOUT_MS = 15000;
const REVERSE_TIMEOUT_MS = 15000;
/** Nominatim public instances require at most 1 request per second. */
const REVERSE_MIN_INTERVAL_MS = 1100;

let lastReverseAt: number | null = null;

function toDeviceFix(position: ExpoLocation.LocationObject): DeviceFix {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: typeof position.coords.accuracy === "number" ? position.coords.accuracy : null,
  };
}

async function getFix(): Promise<DeviceFix> {
  const permission = await ExpoLocation.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new DeviceLocationError("permission_denied");
  }

  let position: ExpoLocation.LocationObject;
  try {
    position = await Promise.race([
      ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.Balanced }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new DeviceLocationError("timeout")), FIX_TIMEOUT_MS),
      ),
    ]);
  } catch (error) {
    if (error instanceof DeviceLocationError) throw error;
    throw new DeviceLocationError("unavailable");
  }

  const fix = toDeviceFix(position);
  if (!isValidFix(fix.latitude, fix.longitude) || !isAccuracyAcceptable(fix)) {
    throw new DeviceLocationError("unavailable");
  }
  return fix;
}

async function reverseGeocode(fix: DeviceFix): Promise<PlaceLocation> {
  const wait = lastReverseAt === null ? 0 : Math.max(0, REVERSE_MIN_INTERVAL_MS - (Date.now() - lastReverseAt));
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastReverseAt = Date.now();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REVERSE_TIMEOUT_MS);

  const url =
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
    `&lat=${fix.latitude}&lon=${fix.longitude}&zoom=18&addressdetails=1`;
  const headers: Record<string, string> = { Accept: "application/json", "Accept-Language": "en" };
  if (Platform.OS !== "web") {
    headers["User-Agent"] = "Chalte/0.1.0 (development)";
  }

  try {
    let response: Response;
    try {
      response = await fetch(url, { method: "GET", headers, signal: controller.signal });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new DeviceLocationError("timeout");
      }
      throw new DeviceLocationError("unreachable");
    }

    if (response.status === 429 || response.status === 503) {
      throw new DeviceLocationError("busy");
    }
    if (!response.ok) {
      throw new DeviceLocationError("unreachable");
    }

    const payload: unknown = await response.json();
    const place = placeFromReverseGeocode(payload, fix);
    if (!place) {
      throw new DeviceLocationError("unavailable");
    }
    return place;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One-shot device fix for the trip origin: ask permission, read GPS, then name
 * the place with a Nominatim reverse lookup so the selection keeps the shared
 * PlaceLocation shape.
 */
export async function getCurrentPlace(): Promise<PlaceLocation> {
  const fix = await getFix();
  return reverseGeocode(fix);
}
