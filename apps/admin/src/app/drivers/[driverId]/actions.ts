"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ReviewState } from "@/lib/action-states";
import { getAdminSession } from "@/lib/admin-auth";
import { reviewDriverApplication, type ReviewDecision } from "@/lib/driver-review";

const DRIVER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export async function reviewDriverAction(
  _previous: ReviewState,
  formData: FormData,
): Promise<ReviewState> {
  const session = await getAdminSession();
  if (!session) {
    return { error: "Your admin session has expired. Sign in again and retry." };
  }

  const driverId = formData.get("driverId");
  const decisionValue = formData.get("decision");
  const noteValue = formData.get("note");

  if (typeof driverId !== "string" || !DRIVER_ID_PATTERN.test(driverId)) {
    return { error: "Invalid review request." };
  }
  if (decisionValue !== "approve" && decisionValue !== "reject") {
    return { error: "Choose approve or reject." };
  }

  const decision: ReviewDecision = decisionValue;
  const note = typeof noteValue === "string" ? noteValue : "";

  const result = await reviewDriverApplication({
    driverId,
    decision,
    note,
    actorId: session.uid,
    actorEmail: session.email ?? null,
  });

  if (!result.ok) {
    return { error: result.message };
  }

  revalidatePath("/");
  revalidatePath(`/drivers/${driverId}`);
  redirect(`/drivers/${driverId}?reviewed=1`);
}
