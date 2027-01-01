/**
 * Flexible route matching for ride search.
 *
 * A ride matches when the requested origin is within the origin proximity
 * threshold of the published ride's origin AND the requested destination is
 * within the destination threshold of the published ride's destination, using
 * the stored latitude/longitude of both places. Direction is preserved: a
 * reverse-direction ride does not match. Rides or requests without coordinates
 * fall back to the place-name match.
 *
 * All tunable values live here so thresholds can be adjusted in one place.
 */
export const ROUTE_MATCH_THRESHOLDS = {
  /** Maximum distance (km) between the requested origin and the ride's origin. */
  originKm: 30,
  /** Maximum distance (km) between the requested destination and the ride's destination. */
  destinationKm: 20,
} as const;

export interface RouteMatchThresholds {
  originKm: number;
  destinationKm: number;
}

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface MatchablePlace {
  name?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
}

export interface MatchableRide {
  origin: MatchablePlace;
  destination: MatchablePlace;
}

export interface MatchableSearch {
  from: string;
  to: string;
  origin?: GeoPoint | null;
  destination?: GeoPoint | null;
}

const EARTH_RADIUS_KM = 6371.0088;

/** True when the value carries usable latitude/longitude numbers. */
export function hasCoordinates(value: MatchablePlace | null | undefined): value is GeoPoint {
  if (!value) return false;
  const { latitude, longitude } = value;
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

/** Great-circle distance in kilometres between two coordinates. */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(b.latitude - a.latitude);
  const deltaLon = toRadians(b.longitude - a.longitude);
  const latA = toRadians(a.latitude);
  const latB = toRadians(b.latitude);
  const h =
    Math.sin(deltaLat / 2) ** 2 + Math.cos(latA) * Math.cos(latB) * Math.sin(deltaLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function placeMatchesText(place: MatchablePlace | undefined, query: string): boolean {
  if (!place) return false;
  const haystack = normalizeText(`${place.city ?? ""} ${place.name ?? ""}`);
  return normalizeText(query) !== "" && haystack.includes(normalizeText(query));
}

/**
 * Coordinate match, or null when the ride or the request lacks coordinates.
 * Both endpoints must be within their thresholds, and the requested origin must
 * sit at the ride's origin end and the requested destination at the ride's
 * destination end, which rejects a reverse-direction ride even on short trips.
 */
export function rideMatchesByProximity(
  ride: MatchableRide,
  search: MatchableSearch,
  thresholds: RouteMatchThresholds = ROUTE_MATCH_THRESHOLDS,
): boolean | null {
  if (
    !hasCoordinates(ride.origin) ||
    !hasCoordinates(ride.destination) ||
    !hasCoordinates(search.origin) ||
    !hasCoordinates(search.destination)
  ) {
    return null;
  }
  const rideOrigin: GeoPoint = ride.origin;
  const rideDestination: GeoPoint = ride.destination;
  const requestedOrigin: GeoPoint = search.origin;
  const requestedDestination: GeoPoint = search.destination;

  const originDistance = distanceKm(requestedOrigin, rideOrigin);
  const destinationDistance = distanceKm(requestedDestination, rideDestination);
  if (originDistance > thresholds.originKm || destinationDistance > thresholds.destinationKm) {
    return false;
  }

  const originToRideDestination = distanceKm(requestedOrigin, rideDestination);
  const destinationToRideOrigin = distanceKm(requestedDestination, rideOrigin);
  return originDistance <= originToRideDestination && destinationDistance <= destinationToRideOrigin;
}

/**
 * Decides whether a ride matches a search. Uses coordinate proximity when the
 * ride and the request both carry coordinates; otherwise falls back to the
 * place-name match.
 */
export function rideMatchesSearch(
  ride: MatchableRide,
  search: MatchableSearch,
  thresholds: RouteMatchThresholds = ROUTE_MATCH_THRESHOLDS,
): boolean {
  const proximity = rideMatchesByProximity(ride, search, thresholds);
  if (proximity !== null) {
    return proximity;
  }
  return placeMatchesText(ride.origin, search.from) && placeMatchesText(ride.destination, search.to);
}
