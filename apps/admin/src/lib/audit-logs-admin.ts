import "server-only";

import { PAGE_SIZE, cursorSnapshot, type PageLink } from "@/lib/admin-common";
import { getAdminFirestore } from "@/lib/firebase-admin";
import { parseAuditRow, type AuditRow } from "@/lib/overview-admin";

export const AUDIT_ACTION_FILTERS = [
  "all",
  "member",
  "ride",
  "joinRequest",
  "report",
  "driver",
] as const;
export type AuditActionFilter = (typeof AUDIT_ACTION_FILTERS)[number];

export interface AuditListResult {
  rows: AuditRow[];
  page: PageLink;
  loadError: string | null;
}

/** Audit log list, newest first; optional prefix filter on the action name. */
export async function listAuditLogs(input: {
  group: AuditActionFilter;
  token: string;
}): Promise<AuditListResult> {
  try {
    const db = getAdminFirestore();
    let query = db.collection("auditLogs").orderBy("createdAt", "desc").limit(PAGE_SIZE + 1);
    if (input.group !== "all") {
      query = db
        .collection("auditLogs")
        .where("action", ">=", `${input.group}.`)
        .where("action", "<", `${input.group}/`)
        .orderBy("action")
        .limit(100);
      const snap = await query.get();
      const rows = snap.docs.map((doc) => parseAuditRow(doc.id, doc.data()));
      rows.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      return {
        rows: rows.slice(0, PAGE_SIZE),
        page: { hasNext: false, nextToken: null, shown: Math.min(rows.length, PAGE_SIZE) },
        loadError: null,
      };
    }
    if (input.token) {
      const cursor = await cursorSnapshot("auditLogs", input.token);
      if (cursor) query = query.startAfter(cursor);
    }
    const snap = await query.get();
    const hasNext = snap.docs.length > PAGE_SIZE;
    const pageDocs = snap.docs.slice(0, PAGE_SIZE);
    return {
      rows: pageDocs.map((doc) => parseAuditRow(doc.id, doc.data())),
      page: {
        hasNext,
        nextToken: hasNext ? (pageDocs[pageDocs.length - 1]?.id ?? null) : null,
        shown: pageDocs.length,
      },
      loadError: null,
    };
  } catch (error) {
    console.error("listAuditLogs failed", error);
    return {
      rows: [],
      page: { hasNext: false, nextToken: null, shown: 0 },
      loadError: "Couldn't load the audit log. Check the Firebase Admin environment and try again.",
    };
  }
}
