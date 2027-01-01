/** Pure URL and response handling for the OSRM-compatible routing API. */

export interface RouteDistance {
  distanceMeters: number;
  durationSeconds: number | null;
}

export function buildOsrmRouteUrl(
  baseUrl: string,
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
): string {
  const base = baseUrl.replace(/\/+$/, "");
  const from = `${origin.longitude},${origin.latitude}`;
  const to = `${destination.longitude},${destination.latitude}`;
  return `${base}/route/v1/driving/${from};${to}?overview=false&alternatives=false&steps=false`;
}

/** Reads routes[0] from an OSRM `route` response; null when missing or invalid. */
export function parseOsrmRoute(payload: unknown): RouteDistance | null {
  if (typeof payload !== "object" || payload === null) return null;
  const code = (payload as { code?: unknown }).code;
  if (code !== "Ok") return null;
  const routes = (payload as { routes?: unknown }).routes;
  if (!Array.isArray(routes) || routes.length === 0) return null;
  const first = routes[0] as { distance?: unknown; duration?: unknown };
  const distance = first?.distance;
  if (typeof distance !== "number" || !Number.isFinite(distance) || distance <= 0) return null;
  const duration = typeof first?.duration === "number" && Number.isFinite(first.duration) ? first.duration : null;
  return { distanceMeters: distance, durationSeconds: duration };
}
