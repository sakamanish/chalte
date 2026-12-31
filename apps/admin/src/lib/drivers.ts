import "server-only";

import { Timestamp, type DocumentData } from "firebase-admin/firestore";

import { getAdminFirestore } from "@/lib/firebase-admin";

export const DRIVER_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];
export type DriverStatusFilter = DriverStatus | "all";
export const DRIVER_STATUS_FILTERS: DriverStatusFilter[] = [
  "all",
  "pending",
  "approved",
  "rejected",
  "suspended",
];

export interface DriverVehicle {
  make: string | null;
  model: string | null;
  registrationNumber: string | null;
  passengerSeats: number | null;
}

export interface ApplicantProfile {
  uid: string;
  name: string | null;
  phone: string | null;
  email: string | null;
}

export interface DriverApplication {
  uid: string;
  status: DriverStatus | "unknown";
  licenseNumber: string | null;
  licenceStoragePath: string | null;
  vehicle: DriverVehicle | null;
  submittedAt: Date | null;
  updatedAt: Date | null;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  applicant: ApplicantProfile | null;
}

export interface DriverListResult {
  applications: DriverApplication[];
  counts: Record<DriverStatusFilter, number>;
  loadError: string | null;
}

export interface DriverDetailResult {
  application: DriverApplication | null;
  reviewerEmail: string | null;
  loadError: string | null;
}

const DRIVER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function toDate(value: unknown): Date | null {
  return value instanceof Timestamp ? value.toDate() : null;
}

function parseStatus(value: unknown): DriverStatus | "unknown" {
  return typeof value === "string" && (DRIVER_STATUSES as readonly string[]).includes(value)
    ? (value as DriverStatus)
    : "unknown";
}

function parseVehicle(value: unknown): DriverVehicle | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const data = value as Record<string, unknown>;
  return {
    make: text(data.make),
    model: text(data.model),
    registrationNumber: text(data.registrationNumber),
    passengerSeats: typeof data.passengerSeats === "number" ? data.passengerSeats : null,
  };
}

function parseApplication(uid: string, data: DocumentData): DriverApplication {
  return {
    uid,
    status: parseStatus(data.status),
    licenseNumber: text(data.licenseNumber),
    licenceStoragePath: text(data.licenceStoragePath),
    vehicle: parseVehicle(data.vehicle),
    submittedAt: toDate(data.submittedAt),
    updatedAt: toDate(data.updatedAt),
    reviewedAt: toDate(data.reviewedAt),
    reviewedBy: text(data.reviewedBy),
    reviewNote: text(data.reviewNote),
    applicant: null,
  };
}

function parseApplicant(uid: string, data: DocumentData): ApplicantProfile {
  return {
    uid,
    name: text(data.name),
    phone: text(data.phone),
    email: text(data.email),
  };
}

function emptyCounts(): Record<DriverStatusFilter, number> {
  return { all: 0, pending: 0, approved: 0, rejected: 0, suspended: 0 };
}

export async function listDriverApplications(filter: DriverStatusFilter): Promise<DriverListResult> {
  try {
    const db = getAdminFirestore();
    const snapshot = await db.collection("drivers").get();
    const applications = snapshot.docs.map((doc) => parseApplication(doc.id, doc.data()));

    const uids = [...new Set(applications.map((application) => application.uid))];
    if (uids.length > 0) {
      const userDocs = await db.getAll(...uids.map((uid) => db.collection("users").doc(uid)));
      const applicants = new Map(
        userDocs
          .filter((doc) => doc.exists)
          .map((doc) => [doc.id, parseApplicant(doc.id, doc.data() ?? {})]),
      );
      for (const application of applications) {
        application.applicant = applicants.get(application.uid) ?? null;
      }
    }

    const counts = emptyCounts();
    for (const application of applications) {
      counts.all += 1;
      if (application.status !== "unknown") {
        counts[application.status] += 1;
      }
    }

    applications.sort((a, b) => {
      if ((a.status === "pending") !== (b.status === "pending")) {
        return a.status === "pending" ? -1 : 1;
      }
      return (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0);
    });

    const filtered =
      filter === "all" ? applications : applications.filter((a) => a.status === filter);
    return { applications: filtered, counts, loadError: null };
  } catch (error) {
    console.error("listDriverApplications failed", error);
    return {
      applications: [],
      counts: emptyCounts(),
      loadError:
        "Couldn't load member verifications. Check the Firebase Admin environment and try again.",
    };
  }
}

export async function getDriverApplication(uid: string): Promise<DriverDetailResult> {
  if (!DRIVER_ID_PATTERN.test(uid)) {
    return { application: null, reviewerEmail: null, loadError: null };
  }

  try {
    const db = getAdminFirestore();
    const snapshot = await db.collection("drivers").doc(uid).get();
    if (!snapshot.exists) {
      return { application: null, reviewerEmail: null, loadError: null };
    }

    const application = parseApplication(uid, snapshot.data() ?? {});
    const userSnapshot = await db.collection("users").doc(uid).get();
    application.applicant = userSnapshot.exists
      ? parseApplicant(uid, userSnapshot.data() ?? {})
      : null;

    let reviewerEmail: string | null = null;
    if (application.reviewedBy) {
      const reviewerSnapshot = await db.collection("users").doc(application.reviewedBy).get();
      const reviewer = reviewerSnapshot.exists
        ? parseApplicant(application.reviewedBy, reviewerSnapshot.data() ?? {})
        : null;
      reviewerEmail = reviewer?.email ?? reviewer?.name ?? null;
    }

    return { application, reviewerEmail, loadError: null };
  } catch (error) {
    console.error("getDriverApplication failed", error);
    return {
      application: null,
      reviewerEmail: null,
      loadError:
        "Couldn't load this member verification. Check the Firebase Admin environment and try again.",
    };
  }
}

export function isSafeLicencePath(uid: string, storagePath: string): boolean {
  return (
    storagePath.startsWith(`verificationDocuments/${uid}/`) &&
    !storagePath.includes("..") &&
    !storagePath.includes("//")
  );
}

export function licenceFileName(storagePath: string): string {
  return storagePath.split("/").pop() ?? storagePath;
}
