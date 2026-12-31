import "server-only";

import { FieldValue } from "firebase-admin/firestore";

import { getAdminFirestore } from "@/lib/firebase-admin";

export type ReviewDecision = "approve" | "reject";
export const REVIEW_NOTE_MAX_LENGTH = 500;
export const REVIEW_NOTE_MIN_LENGTH = 5;

export interface ReviewInput {
  driverId: string;
  decision: ReviewDecision;
  note: string;
  actorId: string;
  actorEmail?: string | null;
}

export type ReviewResult =
  | { ok: true; status: "approved" | "rejected" }
  | { ok: false; code: "not_found" | "conflict" | "invalid" | "failed"; message: string };

const DRIVER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

class ReviewFailure extends Error {
  readonly code: "not_found" | "conflict";

  constructor(code: "not_found" | "conflict", message: string) {
    super(message);
    this.name = "ReviewFailure";
    this.code = code;
  }
}

export async function reviewDriverApplication(input: ReviewInput): Promise<ReviewResult> {
  if (!DRIVER_ID_PATTERN.test(input.driverId)) {
    return { ok: false, code: "invalid", message: "Invalid member reference." };
  }

  const note = input.note.trim();
  if (input.decision === "reject" && note.length < REVIEW_NOTE_MIN_LENGTH) {
    return {
      ok: false,
      code: "invalid",
      message: `Add a short reason for rejecting (at least ${REVIEW_NOTE_MIN_LENGTH} characters).`,
    };
  }
  if (note.length > REVIEW_NOTE_MAX_LENGTH) {
    return {
      ok: false,
      code: "invalid",
      message: `Keep the note under ${REVIEW_NOTE_MAX_LENGTH} characters.`,
    };
  }

  const nextStatus = input.decision === "approve" ? "approved" : "rejected";
  const db = getAdminFirestore();
  const driverRef = db.collection("drivers").doc(input.driverId);
  const auditRef = db.collection("auditLogs").doc();

  try {
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(driverRef);
      const current = snapshot.data() as { status?: unknown } | undefined;
      if (!snapshot.exists || !current) {
        throw new ReviewFailure("not_found", "Member verification not found.");
      }
      if (current.status !== "pending") {
        throw new ReviewFailure(
          "conflict",
          "This application has already been reviewed. Reload the page.",
        );
      }

      transaction.update(driverRef, {
        status: nextStatus,
        reviewedBy: input.actorId,
        reviewedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        reviewNote: input.decision === "reject" ? note : FieldValue.delete(),
      });

      transaction.set(auditRef, {
        actorId: input.actorId,
        actorEmail: input.actorEmail ?? null,
        action:
          input.decision === "approve"
            ? "driver.application.approved"
            : "driver.application.rejected",
        targetType: "driver",
        targetId: input.driverId,
        metadata: {
          previousStatus: current.status,
          note: input.decision === "reject" ? note : null,
        },
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    return { ok: true, status: nextStatus };
  } catch (error) {
    if (error instanceof ReviewFailure) {
      return { ok: false, code: error.code, message: error.message };
    }
    console.error("reviewDriverApplication failed", error);
    return { ok: false, code: "failed", message: "Couldn't save the review. Try again." };
  }
}
