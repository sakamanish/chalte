import type { PlaceLocation } from "@chalte/types";

export function formatCoordinates(place: PlaceLocation): string {
  return `Selected · ${place.latitude.toFixed(4)}, ${place.longitude.toFixed(4)}`;
}

export function formatTimeValue(time: string): string {
  return time.trim();
}
