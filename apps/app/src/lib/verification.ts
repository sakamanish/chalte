export type VerificationStatus = "pending" | "approved" | "rejected" | "suspended";

export interface VerificationLike {
  status?: string | null;
}

export function verificationStatusOf(
  application: VerificationLike | null | undefined,
): VerificationStatus | null {
  const status = application?.status;
  if (status === "pending" || status === "approved" || status === "rejected" || status === "suspended") {
    return status;
  }
  return null;
}

// The verified badge is tied to the member account: it shows only while the
// account's single verification record is approved.
export function isVerifiedMember(application: VerificationLike | null | undefined): boolean {
  return verificationStatusOf(application) === "approved";
}

// A member submits once. Only a rejected application can be submitted again.
export function canSubmitVerification(application: VerificationLike | null | undefined): boolean {
  const status = verificationStatusOf(application);
  return status === null || status === "rejected";
}

export function verificationStatusLabel(status: VerificationStatus | null | undefined): string {
  switch (status) {
    case "pending":
      return "Under review";
    case "approved":
      return "Verified member";
    case "rejected":
      return "Not approved";
    case "suspended":
      return "Suspended";
    default:
      return "Not verified";
  }
}
