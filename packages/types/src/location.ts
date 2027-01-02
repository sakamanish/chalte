export type LocationSource = "search" | "gps";

/**
 * A place the user selected as an origin or destination.
 * Shared across the mobile app, admin and Cloud Functions so stored ride
 * locations keep one shape.
 */
export interface PlaceLocation {
  /** Stable id from the geocoding provider, e.g. "osm:node:123". */
  id: string;
  /** Short readable name, e.g. "Shivajinagar, Pune". */
  name: string;
  /** Full readable address line shown under the name. */
  address: string;
  latitude: number;
  longitude: number;
  /** How the place was chosen: provider search results or the device GPS fix. */
  source: LocationSource;
}

/** The trip endpoints chosen on the location screen. */
export interface LocationSelection {
  origin: PlaceLocation | null;
  destination: PlaceLocation | null;
}
