import "server-only";

import type { DocumentSnapshot, Query } from "firebase-admin/firestore";

import {
  ID_PATTERN,
  PAGE_SIZE,
  cursorSnapshot,
  parseUser,
  text,
  toDate,
  type PageLink,
} from "@/lib/admin-common";
import { getAdminFirestore } from "@/lib/firebase-admin";
import type { AuditRow } from "@/lib/overview-admin";
import { parseAuditRow } from "@/lib/overview-admin";

export const RIDE_STATUS_FILTERS = ["all", "published", "in_progress", "completed", "cancelled"] as const;
export type RideStatusFilter = (typeof RIDE_STATUS_FILTERS)[number];

export interface RideRow {
  id: string;
  driverId: string;
  driverName: string;
  origin: string;
  destination: string;
  departureAt: Date | null;
  seatsTotal: number;
  seatsAvailable: number;
  expensePerSeat: number;
  status: string;
  createdAt: Date | null;
}

export interface RideRequestRow {
  id: string;
  riderId: string;
  riderName: string;
  seatsRequested: number;
  contributionPerSeat: number;
  totalContribution: number;
  status: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  respondedAt: Date | null;
  cancelledByAdmin: string | null;
  adminCancellationReason: string | null;
}

export interface RideReviewRow {
  id: string;
  authorId: string;
  authorName: string;
  rating: number;
  comment: string | null;
  createdAt: Date | null;
}

export interface RideListResult {
  rides: RideRow[];
  page: PageLink;
  loadError: string | null;
}

export interface RideDetailResult {
  ride: (RideRow & { notes: string | null; vehicleSummary: string | null; cancelledByAdmin: string | null; adminCancellationReason: string | null }) | null;
  host: ReturnType<typeof parseUser> | null;
  requests: RideRequestRow[];
  reviews: RideReviewRow[];
  audit: AuditRow[];
  loadError: string | null;
}

export function parseRideRow(id: string, data: Record<string, unknown>): RideRow {
  const origin = (data.origin ?? {}) as Record<string, unknown>;
  const destination = (data.destination ?? {}) as Record<string, unknown>;
  return {
    id,
    driverId: text(data.driverId) ?? "",
    driverName: text(data.driverName) ?? "Chalte member",
    origin: text(origin.city) ?? text(origin.name) ?? "—",
    destination: text(destination.city) ?? text(destination.name) ?? "—",
    departureAt: toDate(data.departureAt),
    seatsTotal: typeof data.seatsTotal === "number" ? data.seatsTotal : 0,
    seatsAvailable: typeof data.seatsAvailable === "number" ? data.seatsAvailable : 0,
    expensePerSeat: typeof data.expensePerSeat === "number" ? data.expensePerSeat : 0,
    status: text(data.status) ?? "unknown",
    createdAt: toDate(data.createdAt),
  };
}

export async function listRides(input: {
  q: string;
  status: RideStatusFilter;
  token: string;
}): Promise<RideListResult> {
  const q = input.q.trim();
  const empty: PageLink = { hasNext: false, nextToken: null, shown: 0 };
  try {
    const db = getAdminFirestore();
    const collection = db.collection("rides");

    if (q) {
      const found = new Map<string, RideRow>();
      const add = (doc: DocumentSnapshot) => {
        if (doc.exists) found.set(doc.id, parseRideRow(doc.id, doc.data() ?? {}));
      };
      const direct = await collection.doc(q).get();
      add(direct);
      const [byHost, byOrigin, byDestination, byHostName, hostUser] = await Promise.all([
        ID_PATTERN.test(q)
          ? collection.where("driverId", "==", q).orderBy("departureAt", "desc").limit(10).get()
          : Promise.resolve(null),
        collection.where("origin.city", ">=", q).where("origin.city", "<=", `${q}\uf8ff`).limit(10).get(),
        collection.where("destination.city", ">=", q).where("destination.city", "<=", `${q}\uf8ff`).limit(10).get(),
        collection.where("driverName", ">=", q).where("driverName", "<=", `${q}\uf8ff`).limit(10).get(),
        ID_PATTERN.test(q) ? db.collection("users").doc(q).get() : Promise.resolve(null),
      ]);
      byHost?.docs.forEach(add);
      byOrigin.docs.forEach(add);
      byDestination.docs.forEach(add);
      byHostName.docs.forEach(add);
      if (hostUser && hostUser.exists) {
        const name = text(hostUser.data()?.name);
        if (name) {
          const byName = await collection
            .where("driverName", "==", name)
            .orderBy("departureAt", "desc")
            .limit(10)
            .get();
          byName.docs.forEach(add);
        }
      }
      let rides = [...found.values()];
      if (input.status !== "all") rides = rides.filter((ride) => ride.status === input.status);
      rides.sort((a, b) => (b.departureAt?.getTime() ?? 0) - (a.departureAt?.getTime() ?? 0));
      const capped = rides.slice(0, 30);
      return {
        rides: capped,
        page: { hasNext: false, nextToken: null, shown: capped.length },
        loadError: null,
      };
    }

    let query: Query = collection;
    if (input.status !== "all") query = query.where("status", "==", input.status);
    query = query.orderBy("departureAt", "desc").limit(PAGE_SIZE + 1);
    if (input.token) {
      const cursor = await cursorSnapshot("rides", input.token);
      if (cursor) query = query.startAfter(cursor);
    }
    const snap = await query.get();
    const hasNext = snap.docs.length > PAGE_SIZE;
    const pageDocs = snap.docs.slice(0, PAGE_SIZE);
    return {
      rides: pageDocs.map((doc) => parseRideRow(doc.id, doc.data() ?? {})),
      page: {
        hasNext,
        nextToken: hasNext ? (pageDocs[pageDocs.length - 1]?.id ?? null) : null,
        shown: pageDocs.length,
      },
      loadError: null,
    };
  } catch (error) {
    console.error("listRides failed", error);
    return {
      rides: [],
      page: empty,
      loadError: "Couldn't load rides. Check the Firebase Admin environment and try again.",
    };
  }
}

export async function getRideDetail(rideId: string): Promise<RideDetailResult> {
  const empty: RideDetailResult = {
    ride: null,
    host: null,
    requests: [],
    reviews: [],
    audit: [],
    loadError: null,
  };
  if (!ID_PATTERN.test(rideId)) return empty;
  try {
    const db = getAdminFirestore();
    const [rideSnap, requestsSnap, reviewsSnap, auditSnap] = await Promise.all([
      db.collection("rides").doc(rideId).get(),
      db.collection("joinRequests").where("rideId", "==", rideId).orderBy("createdAt", "desc").limit(50).get(),
      db.collection("rideReviews").where("rideId", "==", rideId).orderBy("createdAt", "desc").limit(10).get(),
      db.collection("auditLogs").where("targetId", "==", rideId).orderBy("createdAt", "desc").limit(10).get(),
    ]);
    if (!rideSnap.exists) return empty;
    const data = rideSnap.data() ?? {};
    const row = parseRideRow(rideId, data);
    const hostSnap = row.driverId ? await db.collection("users").doc(row.driverId).get() : null;
    return {
      ride: {
        ...row,
        notes: text(data.notes),
        vehicleSummary: text(data.vehicleSummary),
        cancelledByAdmin: text(data.cancelledByAdmin),
        adminCancellationReason: text(data.adminCancellationReason),
      },
      host: hostSnap && hostSnap.exists ? parseUser(hostSnap.data(), hostSnap.id) : null,
      requests: requestsSnap.docs.map((doc) => {
        const req = doc.data();
        return {
          id: doc.id,
          riderId: text(req.riderId) ?? "",
          riderName: text(req.riderName) ?? "Chalte member",
          seatsRequested: typeof req.seatsRequested === "number" ? req.seatsRequested : 0,
          contributionPerSeat: typeof req.contributionPerSeat === "number" ? req.contributionPerSeat : 0,
          totalContribution: typeof req.totalContribution === "number" ? req.totalContribution : 0,
          status: text(req.status) ?? "unknown",
          createdAt: toDate(req.createdAt),
          updatedAt: toDate(req.updatedAt),
          respondedAt: toDate(req.respondedAt),
          cancelledByAdmin: text(req.cancelledByAdmin),
          adminCancellationReason: text(req.adminCancellationReason),
        };
      }),
      reviews: reviewsSnap.docs.map((doc) => {
        const review = doc.data();
        return {
          id: doc.id,
          authorId: text(review.authorId) ?? "",
          authorName: text(review.authorName) ?? "Chalte member",
          rating: typeof review.rating === "number" ? review.rating : 0,
          comment: text(review.comment),
          createdAt: toDate(review.createdAt),
        };
      }),
      audit: auditSnap.docs.map((doc) => parseAuditRow(doc.id, doc.data())),
      loadError: null,
    };
  } catch (error) {
    console.error("getRideDetail failed", error);
    return {
      ...empty,
      loadError: "Couldn't load this ride. Check the Firebase Admin environment and try again.",
    };
  }
}
