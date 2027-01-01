"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ModerationState } from "@/lib/action-states";
import { getAdminSession } from "@/lib/admin-auth";
import { updateReport } from "@/lib/moderation";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const STATUSES = ["open", "under_review", "resolved", "dismissed"] as const;
type ReportDecisionStatus = (typeof STATUSES)[number];

export async function reportDecisionAction(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const session = await getAdminSession();
  if (!session) {
    return { error: "Your admin session has expired. Sign in again and retry." };
  }
  const reportId = formData.get("reportId");
  const statusValue = formData.get("status");
  const noteValue = formData.get("note");
  if (typeof reportId !== "string" || !ID_PATTERN.test(reportId)) {
    return { error: "Invalid report reference." };
  }
  if (typeof statusValue !== "string" || !(STATUSES as readonly string[]).includes(statusValue)) {
    return { error: "Choose a report status." };
  }
  const result = await updateReport({
    reportId,
    nextStatus: statusValue as ReportDecisionStatus,
    note: typeof noteValue === "string" ? noteValue : "",
    actorId: session.uid,
    actorEmail: session.email ?? null,
  });
  if (!result.ok) {
    return { error: result.message };
  }
  revalidatePath("/");
  revalidatePath("/reports");
  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/audit-logs");
  redirect(`/reports/${reportId}?done=updated`);
}
