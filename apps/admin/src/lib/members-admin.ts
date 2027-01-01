import "server-only";

import type { DocumentSnapshot } from "firebase-admin/firestore";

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
import { getDriverApplication, type DriverApplication } from "@/lib/drivers";
import { parseAuditRow, type AuditRow } from "@/lib/overview-admin";

export interface MemberRow {
  uid: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  suspensionReason: string | null;
  createdAt: Date | null;
  driverStatus: DriverApplication["status"] | null;
}

export interface MemberListResult {
  members: MemberRow[];
  page: PageLink;
  loadError: string | null;
}

export interface RatingRow {
  id: string;
  rideId: string;
  raterId: string;
  raterName: string;
  rating: number;
  review: string | null;
  createdAt: Date | null;
}

export interface RideBrief {
  id: string;
  driverId: string;
  driverName: string;
  origin: string;
  destination: string;
  departureAt: Date | null;
  status: string;
  seatsAvailable: number;
  seatsTotal: number;
}

export interface RequestBrief {
  id: string;
  rideId: string;
  driverId: string;
  riderId: string;
  riderName: string;
  status: string;
  seatsRequested: number;
  totalContribution: number;
  createdAt: Date | null;
}

export interface ReportBrief {
  id: string;
  reporterId: string;
  reportedId: string;
  category: string;
  status: string;
  rideId: string | null;
  createdAt: Date | null;
}

export interface MemberDetailResult {
  member: ReturnType<typeof parseUser> | null;
  driver: DriverApplication | null;
  summary: { averageRating: number; ratingsCount: number } | null;
  ratings: RatingRow[];
  publishedRides: RideBrief[];
  requests: RequestBrief[];
  reportsAbout: ReportBrief[];
  reportsBy: ReportBrief[];
  blocksMade: BlockBrief[];
  blockedBy: BlockBrief[];
  audit: AuditRow[];
  loadError: string | null;
}

export interface BlockBrief {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: Date | null;
}

function parseRideBrief(id: string, data: Record<string, unknown>): RideBrief {
  const origin = (data.origin ?? {}) as Record<string, unknown>;
  const destination = (data.destination ?? {}) as Record<string, unknown>;
  return {
    id,
    driverId: text(data.driverId) ?? "",
    driverName: text(data.driverName) ?? "Chalte member",
    origin: text(origin.city) ?? text(origin.name) ?? "—",
    destination: text(destination.city) ?? text(destination.name) ?? "—",
    departureAt: toDate(data.departureAt),
    status: text(data.status) ?? "unknown",
    seatsAvailable: typeof data.seatsAvailable === "number" ? data.seatsAvailable : 0,
    seatsTotal: typeof data.seatsTotal === "number" ? data.seatsTotal : 0,
  };
}

function parseRequestBrief(id: string, data: Record<string, unknown>): RequestBrief {
  return {
    id,
    rideId: text(data.rideId) ?? "",
    driverId: text(data.driverId) ?? "",
    riderId: text(data.riderId) ?? "",
    riderName: text(data.riderName) ?? "Chalte member",
    status: text(data.status) ?? "unknown",
    seatsRequested: typeof data.seatsRequested === "number" ? data.seatsRequested : 0,
    totalContribution: typeof data.totalContribution === "number" ? data.totalContribution : 0,
    createdAt: toDate(data.createdAt),
  };
}

function parseReportBrief(id: string, data: Record<string, unknown>): ReportBrief {
  return {
    id,
    reporterId: text(data.reporterId) ?? "",
    reportedId: text(data.reportedId) ?? "",
    category: text(data.category) ?? "other",
    status: text(data.status) ?? "open",
    rideId: text(data.rideId),
    createdAt: toDate(data.createdAt),
  };
}

async function attachDriverStatuses(members: MemberRow[]): Promise<void> {
  if (members.length === 0) return;
  const db = getAdminFirestore();
  const docs = await db.getAll(...members.map((m) => db.collection("drivers").doc(m.uid)));
  const statuses = new Map(
    docs.map((doc) => [doc.id, text(doc.data()?.status) as DriverApplication["status"] | null]),
  );
  for (const member of members) {
    member.driverStatus = statuses.get(member.uid) ?? null;
  }
}

function rideToListRow(uid: string, data: Record<string, unknown>): MemberRow {
  const user = parseUser(data, uid);
  return {
    uid,
    name: user.name,
    phone: user.phone,
    email: user.email,
    isActive: user.isActive,
    suspensionReason: user.suspensionReason,
    createdAt: user.createdAt,
    driverStatus: null,
  };
}

function documentIdOrder(q: string): "uid" | "phone" | "name" {
  if (/^\d{10}$/.test(q) || /^\+\d{10,13}$/.test(q)) return "phone";
  if (ID_PATTERN.test(q)) return "uid";
  return "name";
}

/** Lists members newest first, or searches by uid, phone or name prefix. */
export async function listMembers(input: {
  q: string;
  token: string;
}): Promise<MemberListResult> {
  const q = input.q.trim();
  const empty: PageLink = { hasNext: false, nextToken: null, shown: 0 };
  try {
    const db = getAdminFirestore();
    if (q) {
      const kind = documentIdOrder(q);
      let docs: DocumentSnapshot[] = [];
      if (kind === "uid") {
        const snap = await db.collection("users").doc(q).get();
        if (snap.exists) docs = [snap];
      } else if (kind === "phone") {
        const digits = q.replace(/\D/g, "");
        const phone = digits.length === 10 ? `+91${digits}` : `+${digits}`;
        const snap = await db.collection("users").where("phone", "==", phone).limit(PAGE_SIZE).get();
        docs = snap.docs;
      } else {
        const snap = await db
          .collection("users")
          .where("name", ">=", q)
          .where("name", "<=", `${q}\uf8ff`)
          .orderBy("name")
          .limit(PAGE_SIZE)
          .get();
        docs = snap.docs;
      }
      const members = docs.map((doc) => rideToListRow(doc.id, doc.data() ?? {}));
      await attachDriverStatuses(members);
      return { members, page: { hasNext: false, nextToken: null, shown: members.length }, loadError: null };
    }

    let query = db.collection("users").orderBy("createdAt", "desc").limit(PAGE_SIZE + 1);
    if (input.token) {
      const cursor = await cursorSnapshot("users", input.token);
      if (cursor) query = query.startAfter(cursor);
    }
    const snap = await query.get();
    const hasNext = snap.docs.length > PAGE_SIZE;
    const pageDocs = snap.docs.slice(0, PAGE_SIZE);
    const members = pageDocs.map((doc) => rideToListRow(doc.id, doc.data() ?? {}));
    await attachDriverStatuses(members);
    return {
      members,
      page: {
        hasNext,
        nextToken: hasNext ? (pageDocs[pageDocs.length - 1]?.id ?? null) : null,
        shown: members.length,
      },
      loadError: null,
    };
  } catch (error) {
    console.error("listMembers failed", error);
    return {
      members: [],
      page: empty,
      loadError: "Couldn't load members. Check the Firebase Admin environment and try again.",
    };
  }
}

export async function getMemberDetail(uid: string): Promise<MemberDetailResult> {
  const empty: MemberDetailResult = {
    member: null,
    driver: null,
    summary: null,
    ratings: [],
    publishedRides: [],
    requests: [],
    reportsAbout: [],
    reportsBy: [],
    blocksMade: [],
    blockedBy: [],
    audit: [],
    loadError: null,
  };
  if (!ID_PATTERN.test(uid)) return empty;
  try {
    const db = getAdminFirestore();
    const [userSnap, driver, summarySnap, ratingsSnap, ridesSnap, requestsSnap, reportsAboutSnap, reportsBySnap, blocksMadeSnap, blockedBySnap, auditSnap] =
      await Promise.all([
        db.collection("users").doc(uid).get(),
        getDriverApplication(uid),
        db.collection("ratingSummaries").doc(uid).get(),
        db.collection("memberRatings").where("targetId", "==", uid).orderBy("createdAt", "desc").limit(10).get(),
        db.collection("rides").where("driverId", "==", uid).orderBy("departureAt", "desc").limit(10).get(),
        db.collection("joinRequests").where("riderId", "==", uid).orderBy("createdAt", "desc").limit(10).get(),
        db.collection("reports").where("reportedId", "==", uid).orderBy("createdAt", "desc").limit(10).get(),
        db.collection("reports").where("reporterId", "==", uid).orderBy("createdAt", "desc").limit(10).get(),
        db.collection("blocks").where("blockerId", "==", uid).limit(10).get(),
        db.collection("blocks").where("blockedId", "==", uid).limit(10).get(),
        db.collection("auditLogs").where("targetId", "==", uid).orderBy("createdAt", "desc").limit(10).get(),
      ]);
    if (!userSnap.exists) {
      return { ...empty, loadError: driver.loadError };
    }
    const summaryData = summarySnap.data();
    return {
      member: parseUser(userSnap.data(), uid),
      driver: driver.application,
      summary: summaryData
        ? {
            averageRating: typeof summaryData.averageRating === "number" ? summaryData.averageRating : 0,
            ratingsCount: typeof summaryData.ratingsCount === "number" ? summaryData.ratingsCount : 0,
          }
        : null,
      ratings: ratingsSnap.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          rideId: text(data.rideId) ?? "",
          raterId: text(data.raterId) ?? "",
          raterName: text(data.raterName) ?? "Chalte member",
          rating: typeof data.rating === "number" ? data.rating : 0,
          review: text(data.review),
          createdAt: toDate(data.createdAt),
        };
      }),
      publishedRides: ridesSnap.docs.map((doc) => parseRideBrief(doc.id, doc.data())),
      requests: requestsSnap.docs.map((doc) => parseRequestBrief(doc.id, doc.data())),
      reportsAbout: reportsAboutSnap.docs.map((doc) => parseReportBrief(doc.id, doc.data())),
      reportsBy: reportsBySnap.docs.map((doc) => parseReportBrief(doc.id, doc.data())),
      blocksMade: blocksMadeSnap.docs.map((doc) => {
        const block = doc.data();
        return { id: doc.id, blockerId: text(block.blockerId) ?? "", blockedId: text(block.blockedId) ?? "", createdAt: toDate(block.createdAt) };
      }),
      blockedBy: blockedBySnap.docs.map((doc) => {
        const block = doc.data();
        return { id: doc.id, blockerId: text(block.blockerId) ?? "", blockedId: text(block.blockedId) ?? "", createdAt: toDate(block.createdAt) };
      }),
      audit: auditSnap.docs.map((doc) => parseAuditRow(doc.id, doc.data())),
      loadError: null,
    };
  } catch (error) {
    console.error("getMemberDetail failed", error);
    return {
      ...empty,
      loadError: "Couldn't load this member. Check the Firebase Admin environment and try again.",
    };
  }
}
