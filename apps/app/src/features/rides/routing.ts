import type { PlaceLocation } from "@chalte/types";

import { buildOsrmRouteUrl, parseOsrmRoute, type RouteDistance } from "./routingCore";

export type RoutingErrorCode = "unavailable" | "unreachable" | "invalid_response";

export class RoutingError extends Error {
  readonly code: RoutingErrorCode;

  constructor(code: RoutingErrorCode, message: string) {
    super(message);
    this.name = "RoutingError";
    this.code = code;
  }
}

/**
 * Road distance between two places. Swap this implementation for a self-hosted
 * OSRM, a paid directions API or a Cloud Function proxy without touching the UI.
 */
export interface RoutingProvider {
  id: string;
  label: string;
  /** Public demo routing is allowed for development only. */
  developmentOnly: boolean;
  getRouteDistance(
    origin: Pick<PlaceLocation, "latitude" | "longitude">,
    destination: Pick<PlaceLocation, "latitude" | "longitude">,
    signal?: AbortSignal,
  ): Promise<RouteDistance>;
}

const REQUEST_TIMEOUT_MS = 10000;
const OSRM_DEMO_URL = "https://router.project-osrm.org";

const UNAVAILABLE_MESSAGE =
  "Route distance is not available in this build. Enter the contribution yourself.";
const UNREACHABLE_MESSAGE = "Couldn't reach the routing service. Enter the contribution yourself.";
const INVALID_MESSAGE = "Couldn't calculate the route distance. Enter the contribution yourself.";

function unavailableProvider(): RoutingProvider {
  return {
    id: "unavailable",
    label: "Unavailable",
    developmentOnly: false,
    getRouteDistance() {
      return Promise.reject(new RoutingError("unavailable", UNAVAILABLE_MESSAGE));
    },
  };
}

function createOsrmProvider(baseUrl: string, developmentOnly: boolean): RoutingProvider {
  return {
    id: developmentOnly ? "osrm-dev" : "osrm",
    label: developmentOnly ? "OSRM demo (development)" : "OSRM",
    developmentOnly,
    async getRouteDistance(origin, destination, signal) {
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, REQUEST_TIMEOUT_MS);
      const forwardAbort = () => controller.abort();
      signal?.addEventListener("abort", forwardAbort, { once: true });
      try {
        let response: Response;
        try {
          response = await fetch(buildOsrmRouteUrl(baseUrl, origin, destination), {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: controller.signal,
          });
        } catch (error) {
          if (timedOut) throw new RoutingError("unreachable", UNREACHABLE_MESSAGE);
          if (error instanceof Error && error.name === "AbortError") throw error;
          throw new RoutingError("unreachable", UNREACHABLE_MESSAGE);
        }
        if (!response.ok) throw new RoutingError("invalid_response", INVALID_MESSAGE);
        let payload: unknown;
        try {
          payload = await response.json();
        } catch (error) {
          if (timedOut) throw new RoutingError("unreachable", UNREACHABLE_MESSAGE);
          if (error instanceof Error && error.name === "AbortError") throw error;
          throw new RoutingError("invalid_response", INVALID_MESSAGE);
        }
        const route = parseOsrmRoute(payload);
        if (!route) throw new RoutingError("invalid_response", INVALID_MESSAGE);
        return route;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", forwardAbort);
      }
    },
  };
}

/**
 * EXPO_PUBLIC_ROUTING_PROVIDER: "osrm-dev" or "none".
 * EXPO_PUBLIC_ROUTING_OSRM_URL: optional base URL of a self-hosted OSRM server.
 * Defaults to the development-only public demo in dev builds and to no provider
 * in production unless a self-hosted URL is configured, because the OSRM demo
 * server must not back a live app.
 */
function resolveRouting(): RoutingProvider {
  const provider = (process.env.EXPO_PUBLIC_ROUTING_PROVIDER ?? "").trim().toLowerCase();
  const selfHostedUrl = (process.env.EXPO_PUBLIC_ROUTING_OSRM_URL ?? "").trim();
  if (provider === "none") return unavailableProvider();
  if (selfHostedUrl) return createOsrmProvider(selfHostedUrl, false);
  if (provider === "osrm-dev") return createOsrmProvider(OSRM_DEMO_URL, true);
  if (typeof __DEV__ !== "undefined" && __DEV__) return createOsrmProvider(OSRM_DEMO_URL, true);
  return unavailableProvider();
}

let activeProvider: RoutingProvider | null = null;

export function getRoutingProvider(): RoutingProvider {
  if (activeProvider) return activeProvider;
  activeProvider = resolveRouting();
  return activeProvider;
}
