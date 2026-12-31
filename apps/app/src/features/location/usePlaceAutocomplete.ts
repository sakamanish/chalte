import { useEffect, useReducer, useRef, useState } from "react";

import {
  AUTOCOMPLETE_DEBOUNCE_MS,
  AUTOCOMPLETE_MIN_QUERY_LENGTH,
  autocompleteReducer,
  INITIAL_AUTOCOMPLETE_STATE,
  matchesSelectedPlace,
  normalizePlaceQuery,
  type AutocompleteState,
} from "./autocompleteCore";
import { GeocodingError, type GeocodingProvider } from "./geocoding";
import { MAX_SEARCH_QUERY_LENGTH } from "./geocodingCore";

const FALLBACK_ERROR_MESSAGE =
  "Couldn't search for places right now. Check your connection and try again.";

function describeError(error: unknown): string {
  if (error instanceof GeocodingError) {
    return error.message;
  }
  return FALLBACK_ERROR_MESSAGE;
}

export interface PlaceAutocompleteResult extends AutocompleteState {
  /** Call after a failed or finished lookup to run the same query again. */
  retry: () => void;
}

/**
 * Debounced place lookup for one Home search field. Reuses the shared
 * geocoding provider (rate limiting, cache and timeout) and never searches for
 * a place that is already selected or for fewer than three characters.
 */
export function usePlaceAutocomplete(
  query: string,
  selectedName: string | null,
  provider: GeocodingProvider,
): PlaceAutocompleteResult {
  const [state, dispatch] = useReducer(autocompleteReducer, INITIAL_AUTOCOMPLETE_STATE);
  const [retryCount, setRetryCount] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const normalized = normalizePlaceQuery(query);
  const alreadySelected = matchesSelectedPlace(query, selectedName);
  const tooShort = normalized.length > 0 && normalized.length < AUTOCOMPLETE_MIN_QUERY_LENGTH;
  const searchable = normalized.length >= AUTOCOMPLETE_MIN_QUERY_LENGTH && !alreadySelected;

  useEffect(() => {
    if (alreadySelected || normalized.length === 0) {
      dispatch({ type: "idle" });
      return;
    }
    if (tooShort) {
      dispatch({ type: "too_short" });
      return;
    }
    if (!searchable) {
      return;
    }

    const controller = new AbortController();
    dispatch({ type: "waiting" });
    const timer = setTimeout(() => {
      abortRef.current?.abort();
      abortRef.current = controller;
      dispatch({ type: "loading" });
      provider
        .search(normalized.slice(0, MAX_SEARCH_QUERY_LENGTH), controller.signal)
        .then((results) => {
          if (controller.signal.aborted) return;
          dispatch({ type: "success", results });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          if (error instanceof Error && error.name === "AbortError") return;
          dispatch({ type: "error", message: describeError(error) });
        });
    }, AUTOCOMPLETE_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [alreadySelected, normalized, provider, retryCount, searchable, tooShort]);

  return {
    ...state,
    retry: () => setRetryCount((count) => count + 1),
  };
}
