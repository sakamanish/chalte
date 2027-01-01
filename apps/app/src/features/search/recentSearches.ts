import type { PlaceLocation } from "@chalte/types";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { sanitizePlace } from "@/features/location/selectionCore";

export interface RecentSearch {
  from: string;
  to: string;
  date: string;
  seats: number;
  /** Chosen origin place with coordinates, when the member picked a suggestion. */
  origin?: PlaceLocation;
  /** Chosen destination place with coordinates, when the member picked a suggestion. */
  destination?: PlaceLocation;
}

export const MAX_RECENT_SEARCHES = 5;

function storageKey(uid: string) {
  return `chalte:recent-searches:${uid}`;
}

function sanitize(value: unknown): RecentSearch | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const item = value as Record<string, unknown>;
  if (
    typeof item.from !== "string" ||
    typeof item.to !== "string" ||
    typeof item.date !== "string" ||
    typeof item.seats !== "number" ||
    !Number.isFinite(item.seats) ||
    !item.from.trim() ||
    !item.to.trim()
  ) {
    return null;
  }
  const origin = sanitizePlace(item.origin);
  const destination = sanitizePlace(item.destination);
  return {
    from: item.from,
    to: item.to,
    date: item.date,
    seats: Math.round(item.seats),
    ...(origin ? { origin } : {}),
    ...(destination ? { destination } : {}),
  };
}

export async function loadRecentSearches(uid: string): Promise<RecentSearch[]> {
  try {
    const stored = await AsyncStorage.getItem(storageKey(uid));
    if (!stored) {
      return [];
    }
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map(sanitize)
      .filter((item): item is RecentSearch => item !== null)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    // Storage is best-effort: recent searches simply start empty.
    return [];
  }
}

export async function saveRecentSearch(uid: string, search: RecentSearch): Promise<RecentSearch[]> {
  const current = await loadRecentSearches(uid);
  const signature = (item: RecentSearch) =>
    [
      item.from.toLowerCase(),
      item.to.toLowerCase(),
      item.date,
      item.seats,
      item.origin ? `${item.origin.latitude.toFixed(3)},${item.origin.longitude.toFixed(3)}` : "",
      item.destination
        ? `${item.destination.latitude.toFixed(3)},${item.destination.longitude.toFixed(3)}`
        : "",
    ].join("|");
  const next = [search, ...current.filter((item) => signature(item) !== signature(search))].slice(
    0,
    MAX_RECENT_SEARCHES,
  );
  try {
    await AsyncStorage.setItem(storageKey(uid), JSON.stringify(next));
  } catch {
    // Storage is best-effort; the search itself still runs.
  }
  return next;
}

export async function clearRecentSearches(uid: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(storageKey(uid));
  } catch {
    // Storage is best-effort; nothing to clean up when it is unavailable.
  }
}
