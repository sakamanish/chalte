#!/usr/bin/env node
// One-time setup: grant (or revoke) the `admin` custom claim for one Firebase Auth user.
// Usage: npm run grant-admin -w @chalte/admin -- <firebase-auth-uid> [--revoke]
// Reads FIREBASE_* settings from the environment or apps/admin/.env (never pass secrets as arguments).

import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const args = process.argv.slice(2);
const uid = args.find((arg) => !arg.startsWith("--"));
const revoke = args.includes("--revoke");

if (!uid) {
  console.error("Usage: npm run grant-admin -w @chalte/admin -- <firebase-auth-uid> [--revoke]");
  process.exit(1);
}

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), "..", ".env");
if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
const useEmulators = process.env.FIREBASE_USE_EMULATORS?.trim() === "true";
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

if (!projectId) {
  console.error("FIREBASE_PROJECT_ID is required (set it in apps/admin/.env or the environment).");
  process.exit(1);
}

const app =
  useEmulators || !clientEmail || !privateKey
    ? initializeApp({ projectId })
    : initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
        projectId,
      });

const auth = getAuth(app);

try {
  const user = await auth.getUser(uid);
  await auth.setCustomUserClaims(uid, revoke ? { admin: null } : { admin: true });
  await auth.revokeRefreshTokens(uid);
  const action = revoke ? "Revoked" : "Granted";
  const identity = user.email ?? user.phoneNumber ?? "no email or phone";
  console.log(`${action} the admin claim for ${uid} (${identity}). Existing sessions were revoked; sign in again.`);
} catch (error) {
  console.error(`Could not update the admin claim for ${uid}:`, error?.message ?? error);
  process.exit(1);
}
