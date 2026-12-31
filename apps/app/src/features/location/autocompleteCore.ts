import type { PlaceLocation } from "@chalte/types";

import { MIN_SEARCH_QUERY_LENGTH } from "./geocodingCore";

/**
 * Pure state and helpers for the inline place autocomplete on the Home search
 * card. No React Native or network imports so it can be exercised in plain
 * Node.
 */

/** Characters typed before a lookup starts (matches the geocoding provider). */
export const AUTOCOMPLETE_MIN_QUERY_LENGTH = MIN_SEARCH_QUERY_LENGTH;

/**
 * Quiet period after the last keystroke before asking the geocoder, so rapid
 * typing does not send one request per character. In-flight requests are
 * cancelled and stale responses ignored when the query changes.
 */
export const AUTOCOMPLETE_DEBOUNCE_MS = 450;

export type AutocompleteStatus =
  | "idle"
  | "too_short"
  | "waiting"
  | "loading"
  | "results"
  | "empty"
  | "error";

export interface AutocompleteState {
  status: AutocompleteStatus;
  results: PlaceLocation[];
  errorMessage: string | null;
}

export const INITIAL_AUTOCOMPLETE_STATE: AutocompleteState = {
  status: "idle",
  results: [],
  errorMessage: null,
};

export type AutocompleteAction =
  | { type: "idle" }
  | { type: "too_short" }
  | { type: "waiting" }
  | { type: "loading" }
  | { type: "success"; results: PlaceLocation[] }
  | { type: "error"; message: string };

export function autocompleteReducer(
  _state: AutocompleteState,
  action: AutocompleteAction,
): AutocompleteState {
  switch (action.type) {
    case "idle":
    case "too_short":
    case "waiting":
      return { status: action.type, results: [], errorMessage: null };
    case "loading":
      return { status: "loading", results: [], errorMessage: null };
    case "success":
      return {
        status: action.results.length > 0 ? "results" : "empty",
        results: action.results,
        errorMessage: null,
      };
    case "error":
      return { status: "error", results: [], errorMessage: action.message };
  }
}

export function normalizePlaceQuery(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** True when the field text is exactly the name of its selected place. */
export function matchesSelectedPlace(query: string, selectedName: string | null): boolean {
  if (!selectedName) return false;
  const normalizedQuery = normalizePlaceQuery(query);
  return normalizedQuery.length > 0 && normalizedQuery === normalizePlaceQuery(selectedName);
}

/** The panel is shown under the active field once there is something to say. */
export function showsSuggestionPanel(state: AutocompleteState): boolean {
  return state.status !== "idle";
}

export function formatCoordinates(place: Pick<PlaceLocation, "latitude" | "longitude">): string {
  return `${place.latitude.toFixed(4)}, ${place.longitude.toFixed(4)}`;
}
