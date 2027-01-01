"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ModerationState } from "@/lib/action-states";
import { getAdminSession } from "@/lib/admin-auth";
import { setMemberSuspended } from "@/lib/moderation";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export async function memberSuspensionAction(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const session = await getAdminSession();
  if (!session) {
    return { error: "Your admin session has expired. Sign in again and retry." };
  }
  const uid = formData.get("uid");
  const decision = formData.get("decision");
  const reasonValue = formData.get("reason");
  if (typeof uid !== "string" || !ID_PATTERN.test(uid)) {
    return { error: "Invalid member reference." };
  }
  if (decision !== "suspend" && decision !== "reactivate") {
    return { error: "Choose suspend or reactivate." };
  }
  const reason = typeof reasonValue === "string" ? reasonValue : "";
  const result = await setMemberSuspended({
    uid,
    suspend: decision === "suspend",
    reason,
    actorId: session.uid,
    actorEmail: session.email ?? null,
  });
  if (!result.ok) {
    return { error: result.message };
  }
  revalidatePath("/");
  revalidatePath("/members");
  revalidatePath(`/members/${uid}`);
  revalidatePath("/audit-logs");
  redirect(`/members/${uid}?done=${decision === "suspend" ? "suspended" : "reactivated"}`);
}
