import { onAuthStateChanged, type User } from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { getFirebaseClient } from "@/lib/firebase";

import {
  fetchUserProfile,
  isFirebaseConfigured,
  signOutUser,
  type AuthResult,
  type UserProfile,
} from "./authService";

export type AuthStatus = "loading" | "unconfigured" | "unauthenticated" | "authenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<AuthResult<{ signedOut: true }>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseConfigured();
  const [status, setStatus] = useState<AuthStatus>(configured ? "loading" : "unconfigured");
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadProfile = useCallback(async (nextUser: User) => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const nextProfile = await fetchUserProfile(nextUser.uid);
      setProfile(nextProfile);
    } catch (error) {
      setProfile(null);
      setProfileError(
        error instanceof Error ? error.message : "Couldn't load your Chalte profile.",
      );
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!configured) {
      return;
    }
    const { auth } = getFirebaseClient();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setStatus("authenticated");
        void loadProfile(nextUser);
      } else {
        setProfile(null);
        setProfileError(null);
        setProfileLoading(false);
        setStatus("unauthenticated");
      }
    });
    return unsubscribe;
  }, [configured, loadProfile]);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await loadProfile(user);
    }
  }, [loadProfile, user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      profile,
      profileLoading,
      profileError,
      refreshProfile,
      signOut: signOutUser,
    }),
    [status, user, profile, profileLoading, profileError, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return context;
}
