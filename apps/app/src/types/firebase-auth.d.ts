import type { Persistence } from "firebase/auth";

// Firebase's published type entry omits the React Native-only export that Metro
// resolves at runtime from `firebase/auth`.
declare module "firebase/auth" {
  export interface ReactNativeAsyncStorage {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  }

  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence;
}
