import "server-only";

import { FieldValue, Timestamp, type Transaction } from "firebase-admin/firestore";

import { ID_PATTERN } from "@/lib/admin-common";
import { getAdminFirestore } from "@/lib/firebase-admin";

export type ModerationResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

const REASON_MIN_LENGTH = 3;
const REASON_MAX_LENGTH = 300;
const REPORT_NOTE_MAX_LENGTH = 1000;

class ModerationFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModerationFailure";
  }
}

interface AuditEntry {
  actorId: string;
  actorEmail: string | null;
  action: string;
  targetType: "member" | "ride" | "joinRequest" | "report";
  targetId: string;
  summary: string;
  reason?: string | null;
  previousStatus?: string | null;
  nextStatus?: string | null;
}

function writeAudit(transaction: Transaction, entry: AuditEntry): void {
  const ref = getAdminFirestore().collection("auditLogs").doc();
  transaction.set(ref, {
    actorId: entry.actorId,
    actorEmail: entry.actorEmail,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    summary: entry.summary,
    reason: entry.reason ?? null,
    previousStatus: entry.previousStatus ?? null,
    nextStatus: entry.nextStatus ?? null,
    createdAt: FieldValue.serverTimestamp(),
  });
}

function cleanReason(value: string, label: string): string | null | "invalid" {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length < REASON_MIN_LENGTH || trimmed.length > REASON_MAX_LENGTH) return "invalid";
  void label;
  return trimmed;
}

function failure(error: unknown, fallback: string): ModerationResult {
  if (error instanceof ModerationFailure) {
    return { ok: false, message: error.message };
  }
  console.error(fallback, error);
  return { ok: false, message: "The action could not be completed. Reload and try again." };
}

/** Suspends (users.isActive = false) or reactivates a member account. */
export async function setMemberSuspended(input: {
  uid: string;
  suspend: boolean;
  reason: string;
  actorId: string;
  actorEmail: string | null;
}): Promise<ModerationResult> {
  if (!ID_PATTERN.test(input.uid)) {
    return { ok: false, message: "Invalid member reference." };
  }
  if (input.uid === input.actorId) {
    return { ok: false, message: "You can't suspend your own admin account." };
  }
  const reason = cleanReason(input.reason, "reason");
  if (input.suspend && reason === "invalid") {
    return {
      ok: false,
      message: `Give a reason for the suspension (${REASON_MIN_LENGTH}–${REASON_MAX_LENGTH} characters).`,
    };
  }
  if (!input.suspend && input.reason.trim().length > REASON_MAX_LENGTH) {
    return { ok: false, message: `Keep the note under ${REASON_MAX_LENGTH} characters.` };
  }

  const db = getAdminFirestore();
  const userRef = db.collection("users").doc(input.uid);
  try {
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(userRef);
      const current = snapshot.data();
      if (!snapshot.exists || !current) {
        throw new ModerationFailure("Member not found.");
      }
      const active = current.isActive !== false;
      if (input.suspend && !active) {
        throw new ModerationFailure("This member is already suspended. Reload the page.");
      }
      if (!input.suspend && active) {
        throw new ModerationFailure("This member is already active. Reload the page.");
      }
      if (input.suspend) {
        transaction.update(userRef, {
          isActive: false,
          suspensionReason: reason,
          suspendedAt: Timestamp.now(),
          suspendedBy: input.actorId,
        });
      } else {
        transaction.update(userRef, {
          isActive: true,
          suspensionReason: FieldValue.delete(),
          suspendedAt: FieldValue.delete(),
          suspendedBy: FieldValue.delete(),
          reactivatedAt: Timestamp.now(),
          reactivatedBy: input.actorId,
          reactivationNote: input.reason.trim() || FieldValue.delete(),
        });
      }
      writeAudit(transaction, {
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        action: input.suspend ? "member.suspended" : "member.reactivated",
        targetType: "member",
        targetId: input.uid,
        summary: input.suspend
          ? "Member suspended: publishing rides and new join requests are blocked."
          : "Member reactivated.",
        reason: input.reason.trim() || null,
        previousStatus: input.suspend ? "active" : "suspended",
        nextStatus: input.suspend ? "suspended" : "active",
      });
    });
    return {
      ok: true,
      message: input.suspend ? "Member suspended." : "Member reactivated.",
    };
  } catch (error) {
    return failure(error, "setMemberSuspended failed");
  }
}

/**
 * Cancels a published or in-progress ride using the same lifecycle rules as
 * the driver cancel: pending requests are marked cancelled, accepted requests
 * stay as the historical record, and completed rides cannot be changed.
 */
export async function adminCancelRide(input: {
  rideId: string;
  reason: string;
  actorId: string;
  actorEmail: string | null;
}): Promise<ModerationResult> {
  if (!ID_PATTERN.test(input.rideId)) {
    return { ok: false, message: "Invalid ride reference." };
  }
  if (input.reason.trim().length > REASON_MAX_LENGTH) {
    return { ok: false, message: `Keep the reason under ${REASON_MAX_LENGTH} characters.` };
  }
  const db = getAdminFirestore();
  const rideRef = db.collection("rides").doc(input.rideId);
  try {
    await db.runTransaction(async (transaction) => {
      const rideSnap = await transaction.get(rideRef);
      const ride = rideSnap.data();
      if (!rideSnap.exists || !ride) {
        throw new ModerationFailure("Ride not found.");
      }
      const status = ride.status;
      if (status !== "published" && status !== "in_progress") {
        throw new ModerationFailure(
          "Only published or in-progress rides can be cancelled. Reload the page.",
        );
      }
      const pending = await transaction.get(
        db
          .collection("joinRequests")
          .where("rideId", "==", input.rideId)
          .where("status", "==", "pending"),
      );
      const now = Timestamp.now();
      for (const requestDoc of pending.docs) {
        transaction.update(requestDoc.ref, {
          status: "cancelled",
          updatedAt: now,
          cancelledByAdmin: input.actorId,
        });
      }
      transaction.update(rideRef, {
        status: "cancelled",
        previousStatus: status,
        updatedAt: now,
        cancelledByAdmin: input.actorId,
        adminCancellationReason: input.reason.trim() || FieldValue.delete(),
        cancelledRequestCount: pending.docs.length,
      });
      writeAudit(transaction, {
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        action: "ride.cancelled",
        targetType: "ride",
        targetId: input.rideId,
        summary: `Ride cancelled by admin (was ${status}); ${pending.docs.length} pending request(s) cancelled.`,
        reason: input.reason.trim() || null,
        previousStatus: status,
        nextStatus: "cancelled",
      });
    });
    return { ok: true, message: "Ride cancelled." };
  } catch (error) {
    return failure(error, "adminCancelRide failed");
  }
}

/** Cancels one pending join request (admin moderation); paid/accepted states are untouched. */
export async function adminCancelJoinRequest(input: {
  requestId: string;
  reason: string;
  actorId: string;
  actorEmail: string | null;
}): Promise<ModerationResult> {
  if (!ID_PATTERN.test(input.requestId)) {
    return { ok: false, message: "Invalid request reference." };
  }
  if (input.reason.trim().length > REASON_MAX_LENGTH) {
    return { ok: false, message: `Keep the reason under ${REASON_MAX_LENGTH} characters.` };
  }
  const db = getAdminFirestore();
  const requestRef = db.collection("joinRequests").doc(input.requestId);
  try {
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(requestRef);
      const request = snapshot.data();
      if (!snapshot.exists || !request) {
        throw new ModerationFailure("Join request not found.");
      }
      if (request.status !== "pending") {
        throw new ModerationFailure(
          "Only pending join requests can be cancelled. Reload the page.",
        );
      }
      transaction.update(requestRef, {
        status: "cancelled",
        updatedAt: Timestamp.now(),
        cancelledByAdmin: input.actorId,
        adminCancellationReason: input.reason.trim() || FieldValue.delete(),
      });
      writeAudit(transaction, {
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        action: "joinRequest.cancelled",
        targetType: "joinRequest",
        targetId: input.requestId,
        summary: "Pending join request cancelled by admin.",
        reason: input.reason.trim() || null,
        previousStatus: "pending",
        nextStatus: "cancelled",
      });
    });
    return { ok: true, message: "Join request cancelled." };
  } catch (error) {
    return failure(error, "adminCancelJoinRequest failed");
  }
}

export const REPORT_TRANSITIONS: Record<string, string[]> = {
  open: ["under_review", "resolved", "dismissed"],
  under_review: ["resolved", "dismissed"],
  resolved: [],
  dismissed: [],
};

/**
 * Updates a report: moves its status along open → under_review → resolved /
 * dismissed, and/or saves an internal admin note. Terminal reports keep their
 * status; notes stay internal (never shown to the reporter or member).
 */
export async function updateReport(input: {
  reportId: string;
  nextStatus: "open" | "under_review" | "resolved" | "dismissed";
  note: string;
  actorId: string;
  actorEmail: string | null;
}): Promise<ModerationResult> {
  if (!ID_PATTERN.test(input.reportId)) {
    return { ok: false, message: "Invalid report reference." };
  }
  const note = input.note.trim();
  if (note.length > REPORT_NOTE_MAX_LENGTH) {
    return { ok: false, message: `Keep the note under ${REPORT_NOTE_MAX_LENGTH} characters.` };
  }
  const db = getAdminFirestore();
  const reportRef = db.collection("reports").doc(input.reportId);
  try {
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reportRef);
      const report = snapshot.data();
      if (!snapshot.exists || !report) {
        throw new ModerationFailure("Report not found.");
      }
      const current = typeof report.status === "string" ? report.status : "open";
      if (current === input.nextStatus) {
        if (note.length === 0) {
          throw new ModerationFailure("Choose a new status or add a note before saving.");
        }
        transaction.update(reportRef, {
          adminNote: note,
          adminNoteBy: input.actorId,
          adminNoteUpdatedAt: Timestamp.now(),
        });
        writeAudit(transaction, {
          actorId: input.actorId,
          actorEmail: input.actorEmail,
          action: "report.note",
          targetType: "report",
          targetId: input.reportId,
          summary: `Admin note saved on ${current} report.`,
          reason: note,
          previousStatus: current,
          nextStatus: current,
        });
        return;
      }
      const allowed = REPORT_TRANSITIONS[current] ?? [];
      if (!allowed.includes(input.nextStatus)) {
        throw new ModerationFailure(
          `A ${current.replace("_", " ")} report can't be moved to ${input.nextStatus.replace("_", " ")}. Reload the page.`,
        );
      }
      if (
        (input.nextStatus === "resolved" || input.nextStatus === "dismissed") &&
        note.length === 0
      ) {
        throw new ModerationFailure("Add a short note explaining the decision.");
      }
      transaction.update(reportRef, {
        status: input.nextStatus,
        ...(note ? { adminNote: note, adminNoteBy: input.actorId, adminNoteUpdatedAt: Timestamp.now() } : {}),
        reviewedBy: input.actorId,
        reviewedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      writeAudit(transaction, {
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        action: `report.${input.nextStatus}`,
        targetType: "report",
        targetId: input.reportId,
        summary: `Report moved from ${current} to ${input.nextStatus}.`,
        reason: note || null,
        previousStatus: current,
        nextStatus: input.nextStatus,
      });
    });
    return { ok: true, message: "Report updated." };
  } catch (error) {
    return failure(error, "updateReport failed");
  }
}
