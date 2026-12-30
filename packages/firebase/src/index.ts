export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const REQUIRED_FIREBASE_CONFIG_KEYS = [
  "apiKey",
  "authDomain",
  "projectId",
  "storageBucket",
  "messagingSenderId",
  "appId",
] as const satisfies readonly (keyof FirebaseClientConfig)[];

export type FirebaseClientConfigKey = (typeof REQUIRED_FIREBASE_CONFIG_KEYS)[number];

export type FirebaseClientConfigInput = Partial<
  Record<FirebaseClientConfigKey, string | undefined>
>;

export function missingFirebaseConfigKeys(
  config: FirebaseClientConfigInput,
): FirebaseClientConfigKey[] {
  return REQUIRED_FIREBASE_CONFIG_KEYS.filter((key) => {
    const value = config[key];
    return typeof value !== "string" || value.trim().length === 0;
  });
}

export function isFirebaseConfigComplete(
  config: FirebaseClientConfigInput,
): config is FirebaseClientConfig {
  return missingFirebaseConfigKeys(config).length === 0;
}

export class FirebaseConfigError extends Error {
  readonly missingKeys: readonly FirebaseClientConfigKey[];

  constructor(missingKeys: readonly FirebaseClientConfigKey[]) {
    super(
      `Firebase client configuration is incomplete. Missing values for: ${missingKeys.join(", ")}.`,
    );
    this.name = "FirebaseConfigError";
    this.missingKeys = missingKeys;
  }
}

export function parseFirebaseClientConfig(input: FirebaseClientConfigInput): FirebaseClientConfig {
  const missingKeys = missingFirebaseConfigKeys(input);
  if (missingKeys.length > 0) {
    throw new FirebaseConfigError(missingKeys);
  }

  return {
    apiKey: input.apiKey!.trim(),
    authDomain: input.authDomain!.trim(),
    projectId: input.projectId!.trim(),
    storageBucket: input.storageBucket!.trim(),
    messagingSenderId: input.messagingSenderId!.trim(),
    appId: input.appId!.trim(),
  };
}
