import "server-only";

import { getAdminFirestore } from "@/lib/firebase-admin";
import { toDate, text } from "@/lib/admin-common";

export interface StatCard {
  label: string;
  value: number | null;
  href: string;
  hint: string;
}

export interface AuditRow {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  summary: string | null;
  reason: string | null;
  previousStatus: string | null;
  nextStatus: string | null;
  createdAt: Date | null;
}

export interface OverviewResult {
  stats: StatCard[];
  recentAudit: AuditRow[];
  loadError: string | null;
}

async function countQuery(
  collection: string,
  filter?: { field: string; value: string | boolean },
): Promise<number | null> {
  try {
    const db = getAdminFirestore();
    const base = db.collection(collection);
    const query = filter ? base.where(filter.field, "==", filter.value) : base;
    const snapshot = await query.count().get();
    return snapshot.data().count;
  } catch (error) {
    console.error("overview count failed", collection, filter, error);
    return null;
  }
}

export function parseAuditRow(id: string, data: Record<string, unknown>): AuditRow {
  return {
    id,
    actorId: text(data.actorId),
    actorEmail: text(data.actorEmail),
    action: text(data.action) ?? "unknown",
    targetType: text(data.targetType),
    targetId: text(data.targetId),
    summary: text(data.summary),
    reason: text(data.reason),
    previousStatus: text(data.previousStatus),
    nextStatus: text(data.nextStatus),
    createdAt: toDate(data.createdAt),
  };
}

export async function getOverview(): Promise<OverviewResult> {
  try {
    const db = getAdminFirestore();
    const [
      members,
      suspended,
      approvedDrivers,
      pendingDrivers,
      ridesPublished,
      ridesInProgress,
      ridesCompleted,
      ridesCancelled,
      pendingRequests,
      reportsOpen,
      reportsUnderReview,
    ] = await Promise.all([
      countQuery("users"),
      countQuery("users", { field: "isActive", value: false }),
      countQuery("drivers", { field: "status", value: "approved" }),
      countQuery("drivers", { field: "status", value: "pending" }),
      countQuery("rides", { field: "status", value: "published" }),
      countQuery("rides", { field: "status", value: "in_progress" }),
      countQuery("rides", { field: "status", value: "completed" }),
      countQuery("rides", { field: "status", value: "cancelled" }),
      countQuery("joinRequests", { field: "status", value: "pending" }),
      countQuery("reports", { field: "status", value: "open" }),
      countQuery("reports", { field: "status", value: "under_review" }),
    ]);
    const stats: StatCard[] = [
      { label: "Total members", value: members, href: "/members", hint: `${suspended ?? "—"} suspended` },
      { label: "Verified drivers", value: approvedDrivers, href: "/drivers?status=approved", hint: "Approved licence applications" },
      { label: "Pending verifications", value: pendingDrivers, href: "/drivers?status=pending", hint: "Awaiting licence review" },
      { label: "Published rides", value: ridesPublished, href: "/rides?status=published", hint: "Upcoming, open for requests" },
      { label: "Rides in progress", value: ridesInProgress, href: "/rides?status=in_progress", hint: "Started, not completed" },
      { label: "Completed rides", value: ridesCompleted, href: "/rides?status=completed", hint: "Finished trips" },
      { label: "Cancelled rides", value: ridesCancelled, href: "/rides?status=cancelled", hint: "Cancelled by host or admin" },
      { label: "Pending join requests", value: pendingRequests, href: "/join-requests?status=pending", hint: "Awaiting host response" },
      { label: "Open reports", value: reportsOpen, href: "/reports?status=open", hint: `${reportsUnderReview ?? "—"} under review` },
    ];

    const auditSnap = await db
      .collection("auditLogs")
      .orderBy("createdAt", "desc")
      .limit(5)
      .get();
    const recentAudit = auditSnap.docs.map((doc) => parseAuditRow(doc.id, doc.data()));
    return { stats, recentAudit, loadError: null };
  } catch (error) {
    console.error("getOverview failed", error);
    return {
      stats: [],
      recentAudit: [],
      loadError:
        "Couldn't load the dashboard. Check the Firebase Admin environment and try again.",
    };
  }
}
