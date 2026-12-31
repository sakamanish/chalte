import type { PlaceLocation } from "@chalte/types";

/**
 * Pure helpers for the development geocoding provider (OpenStreetMap
 * Nominatim). No React Native or network imports so they can be tested with
 * plain Node.
 *
 * Nominatim usage policy (https://operations.osmfoundation.org/policies/nominatim/):
 * - at most 1 request per second per app, never parallel requests;
 * - no client-side autocomplete while typing (search on explicit submit only);
 * - results cached so repeated searches do not hit the service again;
 * - the public instance is development-only; a production provider must be
 *   configured before launch.
 */
export const NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org";
export const NOMINATIM_MIN_INTERVAL_MS = 1100;
export const MIN_SEARCH_QUERY_LENGTH = 3;
export const MAX_SEARCH_QUERY_LENGTH = 120;
export const SEARCH_RESULT_LIMIT = 5;
export const DEFAULT_COUNTRY_CODES = "in";
export const SEARCH_CACHE_SIZE = 25;

export function normalizeSearchQuery(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export type QueryValidation =
  | { ok: true; query: string }
  | { ok: false; reason: "too_short" | "too_long" };

export function validateSearchQuery(raw: string): QueryValidation {
  const query = normalizeSearchQuery(raw);
  if (query.length < MIN_SEARCH_QUERY_LENGTH) return { ok: false, reason: "too_short" };
  if (query.length > MAX_SEARCH_QUERY_LENGTH) return { ok: false, reason: "too_long" };
  return { ok: true, query };
}

export interface NominatimSearchOptions {
  baseUrl?: string;
  limit?: number;
  countryCodes?: string;
}

export function buildNominatimSearchUrl(rawQuery: string, options: NominatimSearchOptions = {}): string {
  const validation = validateSearchQuery(rawQuery);
  if (!validation.ok) {
    throw new Error(`Search query is ${validation.reason.replace("_", " ")}`);
  }
  const baseUrl = (options.baseUrl ?? NOMINATIM_BASE_URL).replace(/\/+$/, "");
  const params = new URLSearchParams({
    q: validation.query,
    format: "jsonv2",
    addressdetails: "1",
    limit: String(options.limit ?? SEARCH_RESULT_LIMIT),
    countrycodes: options.countryCodes ?? DEFAULT_COUNTRY_CODES,
    "accept-language": "en",
    dedupe: "1",
  });
  return `${baseUrl}/search?${params.toString()}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toCoordinate(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toIdPart(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && value.trim() !== "") return value.trim();
  return null;
}

function shortNameFrom(displayName: string, fallback: string): string {
  const first = displayName.split(",")[0]?.trim();
  return first ? first : fallback;
}

/** Parse a Nominatim `/search` JSON payload into `PlaceLocation` items. */
export function parseNominatimResults(payload: unknown, limit = SEARCH_RESULT_LIMIT): PlaceLocation[] {
  if (!Array.isArray(payload)) return [];
  const seen = new Set<string>();
  const results: PlaceLocation[] = [];

  for (const item of payload) {
    if (results.length >= limit) break;
    if (!isRecord(item)) continue;

    const latitude = toCoordinate(item.lat);
    const longitude = toCoordinate(item.lon);
    const displayName = typeof item.display_name === "string" ? normalizeSearchQuery(item.display_name) : "";
    if (latitude === null || longitude === null || !displayName) continue;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) continue;

    const placeId = toIdPart(item.place_id);
    const osmType = toIdPart(item.osm_type);
    const osmId = toIdPart(item.osm_id);
    const id = osmType && osmId ? `osm:${osmType.toLowerCase()}:${osmId}` : placeId ? `osm:place:${placeId}` : null;
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const rawName = typeof item.name === "string" ? normalizeSearchQuery(item.name) : "";
    const name = rawName || shortNameFrom(displayName, displayName);

    results.push({
      id,
      name,
      address: displayName,
      latitude,
      longitude,
      source: "search",
    });
  }

  return results;
}

/** Wait time before the next request is allowed by the 1 req/s budget. */
export function msUntilRequestAllowed(
  lastRequestAt: number | null,
  now: number,
  minIntervalMs = NOMINATIM_MIN_INTERVAL_MS,
): number {
  if (lastRequestAt === null) return 0;
  const elapsed = now - lastRequestAt;
  if (elapsed >= minIntervalMs) return 0;
  return Math.max(0, minIntervalMs - elapsed);
}

export interface SearchCache {
  get(query: string): PlaceLocation[] | undefined;
  set(query: string, results: PlaceLocation[]): void;
  size(): number;
}

export function createSearchCache(maxEntries = SEARCH_CACHE_SIZE): SearchCache {
  const entries = new Map<string, PlaceLocation[]>();
  const keyFor = (query: string) => normalizeSearchQuery(query).toLowerCase();

  return {
    get(query) {
      return entries.get(keyFor(query));
    },
    set(query, results) {
      const key = keyFor(query);
      entries.delete(key);
      entries.set(key, results);
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
    },
    size() {
      return entries.size;
    },
  };
}
