import "server-only";

import type { DocumentSnapshot, Query } from "firebase-admin/firestore";

import {
  ID_PATTERN,
  PAGE_SIZE,
  cursorSnapshot,
  text,
  toDate,
  type PageLink,
} from "@/lib/admin-common";
import { getAdminFirestore } from "@/lib/firebase-admin";
import { parseRideRow, type RideRow } from "@/lib/rides-admin";

export const REQUEST_STATUS_FILTERS = ["all", "pending", "accepted", "rejected", "cancelled"] as const;
export type RequestStatusFilter = (typeof REQUEST_STATUS_FILTERS)[number];

export interface RequestRow {
  id: string;
  rideId: string;
  driverId: string;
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
  ride: RideRow | null;
}

export interface RequestListResult {
  requests: RequestRow[];
  page: PageLink;
  loadError: string | null;
}

function parseRequest(doc: DocumentSnapshot): RequestRow {
  const data = doc.data() ?? {};
  return {
    id: doc.id,
    rideId: text(data.rideId) ?? "",
    driverId: text(data.driverId) ?? "",
    riderId: text(data.riderId) ?? "",
    riderName: text(data.riderName) ?? "Chalte member",
    seatsRequested: typeof data.seatsRequested === "number" ? data.seatsRequested : 0,
    contributionPerSeat: typeof data.contributionPerSeat === "number" ? data.contributionPerSeat : 0,
    totalContribution: typeof data.totalContribution === "number" ? data.totalContribution : 0,
    status: text(data.status) ?? "unknown",
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    respondedAt: toDate(data.respondedAt),
    cancelledByAdmin: text(data.cancelledByAdmin),
    adminCancellationReason: text(data.adminCancellationReason),
    ride: null,
  };
}

async function attachRides(requests: RequestRow[]): Promise<void> {
  const ids = [...new Set(requests.map((request) => request.rideId).filter(Boolean))];
  if (ids.length === 0) return;
  const db = getAdminFirestore();
  const docs = await db.getAll(...ids.map((id) => db.collection("rides").doc(id)));
  const rides = new Map(
    docs.filter((doc) => doc.exists).map((doc) => [doc.id, parseRideRow(doc.id, doc.data() ?? {})]),
  );
  for (const request of requests) {
    request.ride = rides.get(request.rideId) ?? null;
  }
}

/** Lists join requests newest first, filtered by status, or searches by ride or member. */
export async function listJoinRequests(input: {
  q: string;
  status: RequestStatusFilter;
  token: string;
}): Promise<RequestListResult> {
  const q = input.q.trim();
  const empty: PageLink = { hasNext: false, nextToken: null, shown: 0 };
  try {
    const db = getAdminFirestore();
    const collection = db.collection("joinRequests");

    if (q) {
      const found = new Map<string, RequestRow>();
      const add = (doc: DocumentSnapshot) => {
        if (doc.exists) found.set(doc.id, parseRequest(doc));
      };
      const [byRide, byRider, byDriver, byName] = await Promise.all([
        collection.where("rideId", "==", q).orderBy("createdAt", "desc").limit(20).get(),
        ID_PATTERN.test(q) ? collection.where("riderId", "==", q).orderBy("createdAt", "desc").limit(20).get() : Promise.resolve(null),
        ID_PATTERN.test(q) ? collection.where("driverId", "==", q).orderBy("createdAt", "desc").limit(20).get() : Promise.resolve(null),
        collection.where("riderName", ">=", q).where("riderName", "<=", `${q}\uf8ff`).limit(20).get(),
      ]);
      byRide.docs.forEach(add);
      byRider?.docs.forEach(add);
      byDriver?.docs.forEach(add);
      byName.docs.forEach(add);
      let requests = [...found.values()];
      if (input.status !== "all") requests = requests.filter((r) => r.status === input.status);
      requests.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      requests = requests.slice(0, 30);
      await attachRides(requests);
      return {
        requests,
        page: { hasNext: false, nextToken: null, shown: requests.length },
        loadError: null,
      };
    }

    let query: Query = collection;
    if (input.status !== "all") query = query.where("status", "==", input.status);
    query = query.orderBy("createdAt", "desc").limit(PAGE_SIZE + 1);
    if (input.token) {
      const cursor = await cursorSnapshot("joinRequests", input.token);
      if (cursor) query = query.startAfter(cursor);
    }
    const snap = await query.get();
    const hasNext = snap.docs.length > PAGE_SIZE;
    const pageDocs = snap.docs.slice(0, PAGE_SIZE);
    const requests = pageDocs.map(parseRequest);
    await attachRides(requests);
    return {
      requests,
      page: {
        hasNext,
        nextToken: hasNext ? (pageDocs[pageDocs.length - 1]?.id ?? null) : null,
        shown: requests.length,
      },
      loadError: null,
    };
  } catch (error) {
    console.error("listJoinRequests failed", error);
    return {
      requests: [],
      page: empty,
      loadError: "Couldn't load join requests. Check the Firebase Admin environment and try again.",
    };
  }
}
