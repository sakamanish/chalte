"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ModerationState } from "@/lib/action-states";
import { getAdminSession } from "@/lib/admin-auth";
import { adminCancelJoinRequest } from "@/lib/moderation";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export async function cancelJoinRequestAction(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const session = await getAdminSession();
  if (!session) {
    return { error: "Your admin session has expired. Sign in again and retry." };
  }
  const requestId = formData.get("requestId");
  const reasonValue = formData.get("reason");
  if (typeof requestId !== "string" || !ID_PATTERN.test(requestId)) {
    return { error: "Invalid request reference." };
  }
  const result = await adminCancelJoinRequest({
    requestId,
    reason: typeof reasonValue === "string" ? reasonValue : "",
    actorId: session.uid,
    actorEmail: session.email ?? null,
  });
  if (!result.ok) {
    return { error: result.message };
  }
  revalidatePath("/");
  revalidatePath("/join-requests");
  revalidatePath("/rides");
  revalidatePath("/audit-logs");
  redirect("/join-requests?done=cancelled");
}
