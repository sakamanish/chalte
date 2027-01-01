import type { LocationSelection, PlaceLocation } from "@chalte/types";

import type { MapCoordinate, MapMarker } from "../../components/map/types";

export type EndpointField = "origin" | "destination";

export type SelectionAction =
  | { type: "select"; field: EndpointField; place: PlaceLocation }
  | { type: "clear"; field: EndpointField }
  | { type: "swap" }
  | { type: "reset" };

export const EMPTY_SELECTION: LocationSelection = { origin: null, destination: null };

export function endpointLabel(field: EndpointField): string {
  return field === "origin" ? "From" : "To";
}

export function selectionReducer(state: LocationSelection, action: SelectionAction): LocationSelection {
  switch (action.type) {
    case "select":
      return { ...state, [action.field]: action.place };
    case "clear":
      return { ...state, [action.field]: null };
    case "swap":
      return { origin: state.destination, destination: state.origin };
    case "reset":
      return EMPTY_SELECTION;
  }
}

/** Serialises a chosen place for a route query param (Home → /map preview). */
export function encodePlaceParam(place: PlaceLocation): string {
  return JSON.stringify({
    id: place.id,
    name: place.name,
    address: place.address,
    latitude: place.latitude,
    longitude: place.longitude,
  });
}

/** Validates an untrusted value as a chosen place; returns null when malformed. */
export function sanitizePlace(value: unknown): PlaceLocation | null {
  if (!value || typeof value !== "object") return null;
  const { id, name, address, latitude, longitude } = value as Record<string, unknown>;
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof address !== "string" ||
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }
  return { id, name, address, latitude, longitude, source: "search" };
}

/** Reads a place back from a route query param, ignoring malformed values. */
export function decodePlaceParam(raw: string | string[] | undefined): PlaceLocation | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  try {
    return sanitizePlace(JSON.parse(value));
  } catch {
    return null;
  }
}

export function selectionFromParams(
  originRaw: string | string[] | undefined,
  destinationRaw: string | string[] | undefined,
): LocationSelection {
  return {
    origin: decodePlaceParam(originRaw),
    destination: decodePlaceParam(destinationRaw),
  };
}

/** Coordinates of every chosen endpoint, used to fit the map camera. */
export function selectionCoordinates(selection: LocationSelection): MapCoordinate[] {
  const coordinates: MapCoordinate[] = [];
  if (selection.origin) {
    coordinates.push({ latitude: selection.origin.latitude, longitude: selection.origin.longitude });
  }
  if (selection.destination) {
    coordinates.push({
      latitude: selection.destination.latitude,
      longitude: selection.destination.longitude,
    });
  }
  return coordinates;
}

/** A→B pins for the map: orange "A" for origin, navy "B" for destination. */
export function selectionMarkers(selection: LocationSelection): MapMarker[] {
  const markers: MapMarker[] = [];
  if (selection.origin) {
    markers.push({
      id: "origin",
      kind: "origin",
      coordinate: { latitude: selection.origin.latitude, longitude: selection.origin.longitude },
      title: `From: ${selection.origin.name}`,
    });
  }
  if (selection.destination) {
    markers.push({
      id: "destination",
      kind: "destination",
      coordinate: {
        latitude: selection.destination.latitude,
        longitude: selection.destination.longitude,
      },
      title: `To: ${selection.destination.name}`,
    });
  }
  return markers;
}
