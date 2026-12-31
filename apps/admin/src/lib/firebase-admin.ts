import "server-only";

import { cert, getApps, initializeApp, type App, type AppOptions } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage, type Storage } from "firebase-admin/storage";

import { getAdminServerEnv } from "@/env.server";

const ADMIN_APP_NAME = "chalte-admin";

export function getAdminApp(): App {
  const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);
  if (existing) {
    return existing;
  }

  const env = getAdminServerEnv();
  const options: AppOptions = {
    projectId: env.projectId,
    storageBucket: env.storageBucket ?? `${env.projectId}.firebasestorage.app`,
    ...(env.mode === "service-account"
      ? {
          credential: cert({
            projectId: env.projectId,
            clientEmail: env.clientEmail,
            privateKey: env.privateKey,
          }),
        }
      : {}),
  };

  return initializeApp(options, ADMIN_APP_NAME);
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export function getAdminFirestore(): Firestore {
  return getFirestore(getAdminApp());
}

export function getAdminStorage(): Storage {
  return getStorage(getAdminApp());
}
