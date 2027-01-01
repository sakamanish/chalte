export function isEmulatorModeEnabled(): boolean {
  return (
    typeof __DEV__ !== "undefined" &&
    __DEV__ &&
    process.env.NODE_ENV !== "production" &&
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === "true"
  );
}

export function isDevLoginEnabled(): boolean {
  return isEmulatorModeEnabled() && process.env.EXPO_PUBLIC_DEV_LOGIN === "true";
}

export function emulatorHost(): string {
  const host = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST?.trim();
  return host && host.length > 0 ? host : "127.0.0.1";
}

// Emails of the accounts created by firebase/scripts/seed-e2e-emulator.mjs. Emails are not secrets;
// the shared emulator fixture password comes from EXPO_PUBLIC_DEV_LOGIN_PASSWORD and is never committed.
export const DEV_LOGIN_ACCOUNTS = [
  { key: "rider", label: "Rider", email: "rider@chalte.test" },
  { key: "host", label: "Host / driver", email: "host@chalte.test" },
  { key: "rider2", label: "Rider 2", email: "rider2@chalte.test" },
  { key: "driver", label: "Verified driver", email: "driver@chalte.test" },
  { key: "suspended", label: "Suspended user", email: "suspended@chalte.test" },
  { key: "blocker", label: "Blocker", email: "blocker@chalte.test" },
  { key: "admin", label: "Admin", email: "admin@chalte.test" },
] as const;

export function devLoginPassword(): string {
  return process.env.EXPO_PUBLIC_DEV_LOGIN_PASSWORD ?? "";
}
