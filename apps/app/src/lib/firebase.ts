import { initializeFirebaseClient, type FirebaseClient } from "@chalte/firebase/client";
import { connectAuthEmulator } from "firebase/auth";
import { connectFirestoreEmulator } from "firebase/firestore";
import { connectFunctionsEmulator } from "firebase/functions";
import { connectStorageEmulator } from "firebase/storage";

import { emulatorHost, isEmulatorModeEnabled } from "./devLogin";
import { createFirebaseAuth } from "./firebase-auth";

export const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

let client: FirebaseClient | undefined;

export function getFirebaseClient(): FirebaseClient {
  if (!client) {
    client = initializeFirebaseClient(firebaseConfig, { auth: createFirebaseAuth });
    if (isEmulatorModeEnabled()) {
      connectToEmulators(client);
    }
  }
  return client;
}

let emulatorsConnected = false;

function connectToEmulators(target: FirebaseClient): void {
  if (emulatorsConnected) return;
  emulatorsConnected = true;
  const host = emulatorHost();
  connectAuthEmulator(target.auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(target.firestore, host, 8080);
  connectFunctionsEmulator(target.functions, host, 5001);
  connectStorageEmulator(target.storage, host, 9199);
}
