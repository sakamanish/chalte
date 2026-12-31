import type { StyleProp, ViewStyle } from "react-native";

export interface MapCoordinate {
  latitude: number;
  longitude: number;
}

export type MapMarkerKind = "default" | "origin" | "destination";

export interface MapMarker {
  id: string;
  coordinate: MapCoordinate;
  title?: string;
  kind?: MapMarkerKind;
}

export interface MapRegion {
  center: MapCoordinate;
  zoom: number;
}

export interface MapViewProps {
  style?: StyleProp<ViewStyle>;
  initialCenter?: MapCoordinate;
  initialZoom?: number;
  markers?: readonly MapMarker[];
  /** Camera fits these points (with padding) whenever the list changes. */
  fitCoordinates?: readonly MapCoordinate[];
  /** Optional straight dashed connector between points, e.g. A → B. */
  connector?: readonly MapCoordinate[];
  onRegionChange?: (region: MapRegion) => void;
  testID?: string;
}
