"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ModerationState } from "@/lib/action-states";
import { getAdminSession } from "@/lib/admin-auth";
import { adminCancelRide } from "@/lib/moderation";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export async function cancelRideAction(
  _previous: ModerationState,
  formData: FormData,
): Promise<ModerationState> {
  const session = await getAdminSession();
  if (!session) {
    return { error: "Your admin session has expired. Sign in again and retry." };
  }
  const rideId = formData.get("rideId");
  const reasonValue = formData.get("reason");
  if (typeof rideId !== "string" || !ID_PATTERN.test(rideId)) {
    return { error: "Invalid ride reference." };
  }
  const result = await adminCancelRide({
    rideId,
    reason: typeof reasonValue === "string" ? reasonValue : "",
    actorId: session.uid,
    actorEmail: session.email ?? null,
  });
  if (!result.ok) {
    return { error: result.message };
  }
  revalidatePath("/");
  revalidatePath("/rides");
  revalidatePath(`/rides/${rideId}`);
  revalidatePath("/join-requests");
  revalidatePath("/audit-logs");
  redirect(`/rides/${rideId}?done=cancelled`);
}
