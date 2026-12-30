import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getFunctions, type Functions } from "firebase/functions";
import { getStorage, type FirebaseStorage } from "firebase/storage";

import {
  parseFirebaseClientConfig,
  REQUIRED_FIREBASE_CONFIG_KEYS,
  type FirebaseClientConfig,
  type FirebaseClientConfigInput,
} from "./index.js";

export const DEFAULT_FIREBASE_APP_NAME = "[DEFAULT]";
export const DEFAULT_FUNCTIONS_REGION = "asia-south1";

export interface FirebaseClientOptions {
  appName?: string;
  functionsRegion?: string;
  auth?: (app: FirebaseApp) => Auth;
  firestore?: (app: FirebaseApp) => Firestore;
  storage?: (app: FirebaseApp) => FirebaseStorage;
  functions?: (app: FirebaseApp, region: string) => Functions;
}

export interface FirebaseClient {
  app: FirebaseApp;
  auth: Auth;
  firestore: Firestore;
  storage: FirebaseStorage;
  functions: Functions;
  config: FirebaseClientConfig;
}

const clients = new Map<string, FirebaseClient>();

export function initializeFirebaseClient(
  configInput: FirebaseClientConfigInput,
  options: FirebaseClientOptions = {},
): FirebaseClient {
  const config = parseFirebaseClientConfig(configInput);
  const appName = options.appName ?? DEFAULT_FIREBASE_APP_NAME;

  const existing = clients.get(appName);
  if (existing) {
    const configMatches = REQUIRED_FIREBASE_CONFIG_KEYS.every(
      (key) => existing.config[key] === config[key],
    );
    if (!configMatches) {
      throw new Error(
        `Firebase client "${appName}" is already initialized with a different configuration.`,
      );
    }
    return existing;
  }

  const app =
    getApps().find((candidate) => candidate.name === appName) ?? initializeApp(config, appName);
  const functionsRegion = options.functionsRegion ?? DEFAULT_FUNCTIONS_REGION;

  const client: FirebaseClient = {
    app,
    auth: (options.auth ?? getAuth)(app),
    firestore: (options.firestore ?? getFirestore)(app),
    storage: (options.storage ?? getStorage)(app),
    functions: (options.functions ?? getFunctions)(app, functionsRegion),
    config,
  };

  clients.set(appName, client);
  return client;
}

export function getFirebaseClient(appName: string = DEFAULT_FIREBASE_APP_NAME): FirebaseClient {
  const client = clients.get(appName);
  if (!client) {
    throw new Error(
      `Firebase client "${appName}" has not been initialized. Call initializeFirebaseClient() first.`,
    );
  }
  return client;
}
