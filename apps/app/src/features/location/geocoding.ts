import type { PlaceLocation } from "@chalte/types";
import { Platform } from "react-native";

import {
  buildNominatimSearchUrl,
  createSearchCache,
  msUntilRequestAllowed,
  NOMINATIM_MIN_INTERVAL_MS,
  parseNominatimResults,
  SEARCH_RESULT_LIMIT,
  validateSearchQuery,
} from "./geocodingCore";

export type GeocodingErrorCode = "unavailable" | "unreachable" | "busy" | "invalid_response";

export class GeocodingError extends Error {
  readonly code: GeocodingErrorCode;

  constructor(code: GeocodingErrorCode, message: string) {
    super(message);
    this.name = "GeocodingError";
    this.code = code;
  }
}

/**
 * Swap this implementation for a production provider (a self-hosted Nominatim
 * instance, a paid geocoder or a Cloud Function proxy) without touching the UI.
 */
export interface GeocodingProvider {
  id: string;
  label: string;
  /** Public OSM infrastructure is allowed for development only. */
  developmentOnly: boolean;
  /** Nominatim forbids autocomplete while typing; search runs on explicit submit. */
  supportsAutocomplete: boolean;
  attribution: string;
  search(query: string, signal?: AbortSignal): Promise<PlaceLocation[]>;
}

const REQUEST_TIMEOUT_MS = 15000;

const UNAVAILABLE_MESSAGE =
  "Location search is not enabled in this build. Configure a geocoding provider to turn it on.";
const UNREACHABLE_MESSAGE = "Couldn't reach the location search service. Check your connection and try again.";
const TIMEOUT_MESSAGE = "Location search timed out. Check your connection and try again.";
const BUSY_MESSAGE = "Location search is busy right now. Wait a moment and try again.";

function unavailableProvider(): GeocodingProvider {
  return {
    id: "unavailable",
    label: "Unavailable",
    developmentOnly: false,
    supportsAutocomplete: false,
    attribution: "",
    search() {
      return Promise.reject(new GeocodingError("unavailable", UNAVAILABLE_MESSAGE));
    },
  };
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error("Search cancelled");
    error.name = "AbortError";
    throw error;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createNominatimProvider(): GeocodingProvider {
  const cache = createSearchCache();
  let lastRequestAt: number | null = null;
  let queue: Promise<void> = Promise.resolve();

  // Serialise requests so only one is in flight and they are spaced at least
  // NOMINATIM_MIN_INTERVAL_MS apart across the whole app.
  function schedule(minIntervalMs: number): Promise<void> {
    const slot = queue.then(async () => {
      const wait = msUntilRequestAllowed(lastRequestAt, Date.now(), minIntervalMs);
      if (wait > 0) await sleep(wait);
      lastRequestAt = Date.now();
    });
    queue = slot.catch(() => undefined);
    return slot;
  }

  function requestHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Accept-Language": "en",
    };
    // Browsers forbid setting User-Agent; native dev requests identify the app.
    if (Platform.OS !== "web") {
      headers["User-Agent"] = "Chalte/0.1.0 (development)";
    }
    return headers;
  }

  return {
    id: "nominatim-dev",
    label: "OpenStreetMap Nominatim",
    developmentOnly: true,
    supportsAutocomplete: false,
    attribution: "Search by OpenStreetMap Nominatim",
    async search(rawQuery, signal) {
      const validation = validateSearchQuery(rawQuery);
      if (!validation.ok) return [];
      const cached = cache.get(validation.query);
      if (cached) return cached;

      await schedule(NOMINATIM_MIN_INTERVAL_MS);
      throwIfAborted(signal);

      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, REQUEST_TIMEOUT_MS);
      const forwardAbort = () => controller.abort();
      signal?.addEventListener("abort", forwardAbort, { once: true });

      try {
        let response: Response;
        try {
          response = await fetch(buildNominatimSearchUrl(validation.query), {
            method: "GET",
            headers: requestHeaders(),
            signal: controller.signal,
          });
        } catch (error) {
          if (timedOut) throw new GeocodingError("unreachable", TIMEOUT_MESSAGE);
          if (isAbortError(error)) throw error;
          throw new GeocodingError("unreachable", UNREACHABLE_MESSAGE);
        }

        if (response.status === 429 || response.status === 503) {
          throw new GeocodingError("busy", BUSY_MESSAGE);
        }
        if (!response.ok) {
          throw new GeocodingError(
            "invalid_response",
            "Location search returned an error. Wait a moment and try again.",
          );
        }

        let payload: unknown;
        try {
          payload = await response.json();
        } catch (error) {
          if (timedOut) throw new GeocodingError("unreachable", TIMEOUT_MESSAGE);
          if (isAbortError(error)) throw error;
          throw new GeocodingError(
            "invalid_response",
            "Location search returned an unreadable response. Try again.",
          );
        }

        const results = parseNominatimResults(payload, SEARCH_RESULT_LIMIT);
        cache.set(validation.query, results);
        return results;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", forwardAbort);
      }
    },
  };
}

type ProviderId = "nominatim-dev" | "none";

/**
 * EXPO_PUBLIC_GEOCODING_PROVIDER: "nominatim-dev" or "none".
 * Defaults to the development-only Nominatim provider in dev builds and to no
 * provider in production builds, because the public OSM service must not back
 * a live app.
 */
function configuredProviderId(): ProviderId {
  const raw = (process.env.EXPO_PUBLIC_GEOCODING_PROVIDER ?? "").trim().toLowerCase();
  if (raw === "none") return "none";
  if (raw === "nominatim-dev") return "nominatim-dev";
  return typeof __DEV__ !== "undefined" && __DEV__ ? "nominatim-dev" : "none";
}

let activeProvider: GeocodingProvider | null = null;

export function getGeocodingProvider(): GeocodingProvider {
  if (activeProvider) return activeProvider;
  activeProvider = configuredProviderId() === "nominatim-dev" ? createNominatimProvider() : unavailableProvider();
  return activeProvider;
}
