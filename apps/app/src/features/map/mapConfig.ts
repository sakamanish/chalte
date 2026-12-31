import type { StyleSpecification } from "@maplibre/maplibre-react-native";

import type { MapMarkerKind } from "@/components/map/types";
import { colors } from "@/theme";

// Development-only basemap: OpenStreetMap raster tiles served by the OSM
// Foundation's public tile servers. Their tile usage policy forbids relying on
// them for production traffic, so replace this style with a self-hosted or
// provider style before CHALTE serves real users (Phase 2.2+).
export const MAP_ATTRIBUTION = "© OpenStreetMap contributors";
export const MAP_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";

export const DEVELOPMENT_MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    openstreetmap: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: MAP_ATTRIBUTION,
    },
  },
  layers: [
    {
      id: "openstreetmap",
      type: "raster",
      source: "openstreetmap",
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

export interface MarkerStyle {
  badge: string | null;
  backgroundColor: string;
  color: string;
  size: number;
}

// Origin is the orange "A" pin (navy letter, 4.5:1+ contrast), destination is
// the navy "B" pin with white letter.
export const MARKER_STYLES: Record<MapMarkerKind, MarkerStyle> = {
  default: { badge: null, backgroundColor: colors.primary, color: colors.ink, size: 18 },
  origin: { badge: "A", backgroundColor: colors.primary, color: colors.ink, size: 28 },
  destination: { badge: "B", backgroundColor: colors.ink, color: colors.surface, size: 28 },
};

/** Camera padding from the edges, matching the floating route card. */
export const MAP_FIT_PADDING = { top: 64, right: 64, bottom: 96, left: 64 };
export const MAP_FIT_MAX_ZOOM = 14;
export const MAP_SINGLE_POINT_ZOOM = 12;
