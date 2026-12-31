import "maplibre-gl/dist/maplibre-gl.css";

import type { GeoJSONSource, Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import { type ComponentRef, useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";

import {
  DEVELOPMENT_MAP_STYLE,
  MAP_FIT_MAX_ZOOM,
  MAP_FIT_PADDING,
  MAP_SINGLE_POINT_ZOOM,
  MARKER_STYLES,
} from "@/features/map/mapConfig";
import { colors } from "@/theme";

import { MapAttribution } from "./MapAttribution";
import type { MapCoordinate, MapMarker, MapViewProps } from "./types";

const DEFAULT_CENTER = { latitude: 21.1458, longitude: 79.0882 };
const DEFAULT_ZOOM = 4;
const CONNECTOR_SOURCE = "chalte-connector";
const CONNECTOR_LAYER = "chalte-connector-line";

type MapLibreModule = typeof import("maplibre-gl");

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function createMarkerElement(marker: MapMarker): HTMLElement {
  const kind = marker.kind ?? "default";
  const markerStyle = MARKER_STYLES[kind];
  const element = document.createElement("div");
  element.dataset.markerKind = kind;
  element.style.width = `${markerStyle.size}px`;
  element.style.height = `${markerStyle.size}px`;
  element.style.borderRadius = `${markerStyle.size / 2}px`;
  element.style.backgroundColor = markerStyle.backgroundColor;
  element.style.border = `2px solid ${colors.surface}`;
  element.style.boxSizing = "border-box";
  element.style.boxShadow = "0 2px 6px rgba(23, 43, 77, 0.28)";
  if (markerStyle.badge) {
    element.textContent = markerStyle.badge;
    element.style.color = markerStyle.color;
    element.style.fontFamily = "system-ui, -apple-system, 'Segoe UI', sans-serif";
    element.style.fontSize = "13px";
    element.style.fontWeight = "700";
    element.style.lineHeight = `${markerStyle.size - 4}px`;
    element.style.textAlign = "center";
  }
  if (marker.title) {
    element.title = marker.title;
    element.setAttribute("aria-label", marker.title);
  }
  return element;
}

function boundsOf(points: readonly MapCoordinate[]): [[number, number], [number, number]] | null {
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
  return [
    [west, south],
    [east, north],
  ];
}

function fitCamera(map: MapLibreMap, points: readonly MapCoordinate[]): void {
  if (points.length === 0) return;
  const duration = prefersReducedMotion() ? 0 : 500;
  const bounds = boundsOf(points);
  if (bounds) {
    map.fitBounds(bounds, {
      padding: MAP_FIT_PADDING,
      maxZoom: MAP_FIT_MAX_ZOOM,
      duration,
    });
    return;
  }
  const only = points[0];
  if (!only) return;
  map.easeTo({
    center: [only.longitude, only.latitude],
    zoom: MAP_SINGLE_POINT_ZOOM,
    duration,
  });
}

function connectorData(points: readonly MapCoordinate[]) {
  return {
    type: "Feature" as const,
    properties: {},
    geometry: {
      type: "LineString" as const,
      coordinates: points.map((point) => [point.longitude, point.latitude]),
    },
  };
}

function syncConnector(map: MapLibreMap, points: readonly MapCoordinate[]): void {
  if (!map.isStyleLoaded()) return;
  const line = points.length >= 2 ? connectorData(points) : null;
  const existing = map.getSource(CONNECTOR_SOURCE) as GeoJSONSource | undefined;
  if (!existing) {
    if (!line) return;
    map.addSource(CONNECTOR_SOURCE, { type: "geojson", data: line });
  } else {
    existing.setData(
      line ?? {
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: [] },
      },
    );
  }
  if (!map.getLayer(CONNECTOR_LAYER) && line) {
    map.addLayer({
      id: CONNECTOR_LAYER,
      type: "line",
      source: CONNECTOR_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": colors.ink,
        "line-width": 3,
        "line-dasharray": [2, 2],
      },
    });
  }
}

function coordinatesKey(points: readonly MapCoordinate[] | undefined): string {
  if (!points || points.length === 0) return "";
  return points.map((point) => `${point.latitude},${point.longitude}`).join("|");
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
  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const moduleRef = useRef<MapLibreModule | null>(null);
  const markerInstances = useRef<MapLibreMarker[]>([]);
  const markersRef = useRef(markers);
  const fitRef = useRef(fitCoordinates);
  const connectorRef = useRef(connector);
  const onRegionChangeRef = useRef(onRegionChange);

  const markersKey = JSON.stringify(markers);
  const fitKey = coordinatesKey(fitCoordinates);
  const connectorKey = coordinatesKey(connector);

  useEffect(() => {
    markersRef.current = markers;
    fitRef.current = fitCoordinates;
    connectorRef.current = connector;
  }, [markers, fitCoordinates, connector]);

  useEffect(() => {
    onRegionChangeRef.current = onRegionChange;
  }, [onRegionChange]);

  useEffect(() => {
    let cancelled = false;

    const mount = async () => {
      const maplibregl = await import("maplibre-gl");
      if (cancelled) return;
      // Metro does not resolve MapLibre's bundled worker URL, so the worker
      // build copied from node_modules into public/ is served from the app origin.
      maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
      const container = containerRef.current as unknown as HTMLElement | null;
      if (!container) return;

      const map = new maplibregl.Map({
        container,
        style: DEVELOPMENT_MAP_STYLE,
        center: [initialCenter.longitude, initialCenter.latitude],
        zoom: initialZoom,
        attributionControl: false,
      });
      map.on("moveend", () => {
        const center = map.getCenter();
        onRegionChangeRef.current?.({
          center: { latitude: center.lat, longitude: center.lng },
          zoom: map.getZoom(),
        });
      });
      map.on("load", () => {
        if (connectorRef.current) syncConnector(map, connectorRef.current);
        if (fitRef.current && fitRef.current.length > 0) fitCamera(map, fitRef.current);
      });

      moduleRef.current = maplibregl;
      mapRef.current = map;
      markerInstances.current = markersRef.current.map((marker) =>
        new maplibregl.Marker({ element: createMarkerElement(marker) })
          .setLngLat([marker.coordinate.longitude, marker.coordinate.latitude])
          .addTo(map),
      );
    };

    void mount();

    return () => {
      cancelled = true;
      markerInstances.current.forEach((marker) => marker.remove());
      markerInstances.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
      moduleRef.current = null;
    };
  }, [initialCenter.latitude, initialCenter.longitude, initialZoom]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = moduleRef.current;
    if (!map || !maplibregl) return;
    markerInstances.current.forEach((marker) => marker.remove());
    markerInstances.current = (markersRef.current ?? []).map((marker) =>
      new maplibregl.Marker({ element: createMarkerElement(marker) })
        .setLngLat([marker.coordinate.longitude, marker.coordinate.latitude])
        .addTo(map),
    );
  }, [markersKey]);

  useEffect(() => {
    const map = mapRef.current;
    const points = fitRef.current;
    if (!map || !points || points.length === 0) return;
    fitCamera(map, points);
  }, [fitKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    syncConnector(map, connectorRef.current ?? []);
  }, [connectorKey]);

  return (
    <View style={[styles.container, style]} testID={testID}>
      <View
        ref={containerRef}
        style={styles.map}
        testID={testID ? `${testID}-canvas` : undefined}
      />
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
});
