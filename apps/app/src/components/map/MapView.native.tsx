import { Camera, GeoJSONSource, Layer, Map, Marker } from "@maplibre/maplibre-react-native";
import { type ComponentRef, useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";

import {
  DEVELOPMENT_MAP_STYLE,
  MAP_FIT_PADDING,
  MAP_SINGLE_POINT_ZOOM,
  MARKER_STYLES,
} from "@/features/map/mapConfig";
import { colors } from "@/theme";

import { MapAttribution } from "./MapAttribution";
import type { MapCoordinate, MapViewProps } from "./types";

const DEFAULT_CENTER = { latitude: 21.1458, longitude: 79.0882 };
const DEFAULT_ZOOM = 4;
const CONNECTOR_SOURCE = "chalte-connector";
const CONNECTOR_LAYER = "chalte-connector-line";

function coordinatesKey(points: readonly MapCoordinate[] | undefined): string {
  if (!points || points.length === 0) return "";
  return points.map((point) => `${point.latitude},${point.longitude}`).join("|");
}

function boundsOf(points: readonly MapCoordinate[]): [number, number, number, number] | null {
  if (points.length < 2) return null;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const point of points) {
    west = Math.min(west, point.longitude);
    east = Math.max(east, point.longitude);
    south = Math.min(south, point.latitude);
    north = Math.max(north, point.latitude);
  }
  return [west, south, east, north];
}

function connectorFeature(points: readonly MapCoordinate[]) {
  return {
    type: "Feature" as const,
    properties: {},
    geometry: {
      type: "LineString" as const,
      coordinates: points.map((point) => [point.longitude, point.latitude]),
    },
  };
}

export function MapView({
  style,
  initialCenter = DEFAULT_CENTER,
  initialZoom = DEFAULT_ZOOM,
  markers = [],
  fitCoordinates,
  connector,
  onRegionChange,
  testID,
}: MapViewProps) {
  const cameraRef = useRef<ComponentRef<typeof Camera>>(null);
  const fitRef = useRef(fitCoordinates);
  const fitKey = coordinatesKey(fitCoordinates);

  useEffect(() => {
    fitRef.current = fitCoordinates;
  }, [fitCoordinates]);

  useEffect(() => {
    const camera = cameraRef.current;
    const points = fitRef.current;
    if (!camera || !points || points.length === 0) return;
    const bounds = boundsOf(points);
    if (bounds) {
      camera.fitBounds(bounds, {
        padding: MAP_FIT_PADDING,
        duration: 500,
      });
      return;
    }
    const only = points[0];
    if (!only) return;
    camera.easeTo({
      center: [only.longitude, only.latitude],
      zoom: MAP_SINGLE_POINT_ZOOM,
      duration: 500,
    });
  }, [fitKey]);

  const connectorPoints = connector && connector.length >= 2 ? connector : null;

  return (
    <View style={[styles.container, style]} testID={testID}>
      <Map
        style={styles.map}
        mapStyle={DEVELOPMENT_MAP_STYLE}
        attribution={false}
        logo={false}
        compass={false}
        scaleBar={false}
        onRegionDidChange={(event) => {
          if (!onRegionChange) return;
          const { center, zoom } = event.nativeEvent;
          onRegionChange({
            center: { latitude: center[1], longitude: center[0] },
            zoom,
          });
        }}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{
            center: [initialCenter.longitude, initialCenter.latitude],
            zoom: initialZoom,
          }}
        />
        {connectorPoints ? (
          <GeoJSONSource id={CONNECTOR_SOURCE} data={connectorFeature(connectorPoints)}>
            <Layer
              id={CONNECTOR_LAYER}
              type="line"
              source={CONNECTOR_SOURCE}
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{ "line-color": colors.ink, "line-width": 3, "line-dasharray": [2, 2] }}
            />
          </GeoJSONSource>
        ) : null}
        {markers.map((marker) => {
          const markerStyle = MARKER_STYLES[marker.kind ?? "default"];
          return (
            <Marker
              key={marker.id}
              id={marker.id}
              lngLat={[marker.coordinate.longitude, marker.coordinate.latitude]}
              anchor="center"
            >
              <View
                style={[
                  styles.marker,
                  {
                    width: markerStyle.size,
                    height: markerStyle.size,
                    borderRadius: markerStyle.size / 2,
                    backgroundColor: markerStyle.backgroundColor,
                  },
                ]}
                accessibilityLabel={marker.title}
                testID={testID ? `${testID}-marker-${marker.id}` : undefined}
              >
                {markerStyle.badge ? (
                  <Text style={[styles.markerBadge, { color: markerStyle.color }]}>
                    {markerStyle.badge}
                  </Text>
                ) : null}
              </View>
            </Marker>
          );
        })}
      </Map>
      {testID ? <MapAttribution testID={`${testID}-attribution`} /> : <MapAttribution />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
  },
  map: {
    flex: 1,
  },
  marker: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.surface,
  },
  markerBadge: {
    fontSize: 13,
    fontWeight: "700",
  },
});
