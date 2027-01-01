import "server-only";

import { Timestamp, type DocumentData, type DocumentSnapshot } from "firebase-admin/firestore";

import { getAdminFirestore } from "@/lib/firebase-admin";

export const PAGE_SIZE = 20;
export const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export interface PageLink {
  hasNext: boolean;
  nextToken: string | null;
  shown: number;
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

export function toDate(value: unknown): Date | null {
  return value instanceof Timestamp ? value.toDate() : null;
}

export function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/** Builds an admin URL preserving the current filters and page token. */
export function listHref(
  path: string,
  params: Record<string, string | number | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/**
 * Resolves the "next page" cursor: the token is the id of the last document
 * already shown. Returns null when the token is not a valid document id or the
 * document no longer exists (the query then starts from the first page).
 */
export async function cursorSnapshot(
  collection: string,
  token: string,
): Promise<DocumentSnapshot | null> {
  if (!ID_PATTERN.test(token)) return null;
  const db = getAdminFirestore();
  const snapshot = await db.collection(collection).doc(token).get();
  return snapshot.exists ? snapshot : null;
}

export function parseUser(data: DocumentData | undefined, uid: string): {
  uid: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  gender: string | null;
  role: string | null;
  isActive: boolean;
  suspensionReason: string | null;
  suspendedAt: Date | null;
  createdAt: Date | null;
} {
  const user = data ?? {};
  return {
    uid,
    name: text(user.name),
    phone: text(user.phone),
    email: text(user.email),
    gender: text(user.gender),
    role: text(user.role),
    isActive: user.isActive !== false,
    suspensionReason: text(user.suspensionReason),
    suspendedAt: toDate(user.suspendedAt),
    createdAt: toDate(user.createdAt),
  };
}

/** Firestore charges one read per counted entry; failures return null. */
export async function safeCount(collectionPath: string): Promise<number | null> {
  try {
    const snapshot = await getAdminFirestore().collection(collectionPath).count().get();
    return snapshot.data().count;
  } catch (error) {
    console.error("count failed", collectionPath, error);
    return null;
  }
}
