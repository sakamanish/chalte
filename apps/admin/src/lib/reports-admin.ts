import "server-only";

import type { Query } from "firebase-admin/firestore";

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
import { parseRideRow, type RideRow } from "@/lib/rides-admin";

export const REPORT_STATUS_FILTERS = ["all", "open", "under_review", "resolved", "dismissed"] as const;
export type ReportStatusFilter = (typeof REPORT_STATUS_FILTERS)[number];

export const REPORT_CATEGORIES = [
  "inappropriate_behaviour",
  "harassment",
  "safety_concern",
  "misleading_profile",
  "no_show",
  "other",
] as const;

export const REPORT_CATEGORY_LABELS: Record<string, string> = {
  inappropriate_behaviour: "Inappropriate behaviour",
  harassment: "Harassment",
  safety_concern: "Safety concern",
  misleading_profile: "Misleading profile",
  no_show: "No-show",
  other: "Other",
};

export const REPORT_STATUS_LABELS: Record<string, string> = {
  open: "Open",
  under_review: "Under review",
  resolved: "Resolved",
  dismissed: "Dismissed",
};

export interface ReportRow {
  id: string;
  reporterId: string;
  reportedId: string;
  rideId: string | null;
  category: string;
  description: string | null;
  status: string;
  adminNote: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ReportListResult {
  reports: ReportRow[];
  page: PageLink;
  loadError: string | null;
}

export interface ReportDetailResult {
  report: ReportRow | null;
  reporter: ReturnType<typeof parseUser> | null;
  reported: ReturnType<typeof parseUser> | null;
  ride: RideRow | null;
  audit: AuditRow[];
  loadError: string | null;
}

function parseReport(id: string, data: Record<string, unknown>): ReportRow {
  return {
    id,
    reporterId: text(data.reporterId) ?? "",
    reportedId: text(data.reportedId) ?? "",
    rideId: text(data.rideId),
    category: text(data.category) ?? "other",
    description: text(data.description),
    status: text(data.status) ?? "open",
    adminNote: text(data.adminNote),
    reviewedBy: text(data.reviewedBy),
    reviewedAt: toDate(data.reviewedAt),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function listReports(input: {
  q: string;
  status: ReportStatusFilter;
  category: string;
  token: string;
}): Promise<ReportListResult> {
  const q = input.q.trim();
  const category = (REPORT_CATEGORIES as readonly string[]).includes(input.category)
    ? input.category
    : "all";
  const empty: PageLink = { hasNext: false, nextToken: null, shown: 0 };
  try {
    const db = getAdminFirestore();
    const collection = db.collection("reports");

    if (q) {
      const found = new Map<string, ReportRow>();
      const add = (id: string, data: Record<string, unknown> | undefined) => {
        if (data) found.set(id, parseReport(id, data));
      };
      const snap = await collection.doc(q).get();
      add(snap.id, snap.data());
      const [byReporter, byReported] = await Promise.all([
        ID_PATTERN.test(q) ? collection.where("reporterId", "==", q).orderBy("createdAt", "desc").limit(20).get() : Promise.resolve(null),
        ID_PATTERN.test(q) ? collection.where("reportedId", "==", q).orderBy("createdAt", "desc").limit(20).get() : Promise.resolve(null),
      ]);
      byReporter?.docs.forEach((doc) => add(doc.id, doc.data()));
      byReported?.docs.forEach((doc) => add(doc.id, doc.data()));
      let reports = [...found.values()];
      if (input.status !== "all") reports = reports.filter((r) => r.status === input.status);
      if (category !== "all") reports = reports.filter((r) => r.category === category);
      reports = reports.slice(0, 30);
      return {
        reports,
        page: { hasNext: false, nextToken: null, shown: reports.length },
        loadError: null,
      };
    }

    let query: Query = collection;
    if (input.status !== "all") query = query.where("status", "==", input.status);
    if (category !== "all") query = query.where("category", "==", category);
    query = query.orderBy("createdAt", "desc").limit(PAGE_SIZE + 1);
    if (input.token) {
      const cursor = await cursorSnapshot("reports", input.token);
      if (cursor) query = query.startAfter(cursor);
    }
    const snap = await query.get();
    const hasNext = snap.docs.length > PAGE_SIZE;
    const pageDocs = snap.docs.slice(0, PAGE_SIZE);
    return {
      reports: pageDocs.map((doc) => parseReport(doc.id, doc.data() ?? {})),
      page: {
        hasNext,
        nextToken: hasNext ? (pageDocs[pageDocs.length - 1]?.id ?? null) : null,
        shown: pageDocs.length,
      },
      loadError: null,
    };
  } catch (error) {
    console.error("listReports failed", error);
    return {
      reports: [],
      page: empty,
      loadError: "Couldn't load reports. Check the Firebase Admin environment and try again.",
    };
  }
}

export async function getReportDetail(reportId: string): Promise<ReportDetailResult> {
  const empty: ReportDetailResult = {
    report: null,
    reporter: null,
    reported: null,
    ride: null,
    audit: [],
    loadError: null,
  };
  if (!ID_PATTERN.test(reportId)) return empty;
  try {
    const db = getAdminFirestore();
    const reportSnap = await db.collection("reports").doc(reportId).get();
    if (!reportSnap.exists) return empty;
    const report = parseReport(reportSnap.id, reportSnap.data() ?? {});
    const [reporterSnap, reportedSnap, rideSnap, auditSnap] = await Promise.all([
      db.collection("users").doc(report.reporterId).get(),
      db.collection("users").doc(report.reportedId).get(),
      report.rideId ? db.collection("rides").doc(report.rideId).get() : Promise.resolve(null),
      db.collection("auditLogs").where("targetId", "==", reportId).orderBy("createdAt", "desc").limit(10).get(),
    ]);
    return {
      report,
      reporter: reporterSnap.exists ? parseUser(reporterSnap.data(), reporterSnap.id) : null,
      reported: reportedSnap.exists ? parseUser(reportedSnap.data(), reportedSnap.id) : null,
      ride: rideSnap && rideSnap.exists ? parseRideRow(rideSnap.id, rideSnap.data() ?? {}) : null,
      audit: auditSnap.docs.map((doc) => parseAuditRow(doc.id, doc.data())),
      loadError: null,
    };
  } catch (error) {
    console.error("getReportDetail failed", error);
    return {
      ...empty,
      loadError: "Couldn't load this report. Check the Firebase Admin environment and try again.",
    };
  }
}
