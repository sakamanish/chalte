"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { SignInState } from "@/lib/action-states";
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_DURATION_MS } from "@/lib/admin-auth";
import { AdminSignInError, signInAdminWithPassword } from "@/lib/admin-sign-in";

const signInSchema = z.object({
  email: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : ""),
    z.email("Enter a valid email address."),
  ),
  password: z.preprocess(
    (value) => (typeof value === "string" ? value : ""),
    z.string().min(1, "Enter your password."),
  ),
});

export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const fieldErrors: SignInState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === "email" || field === "password") {
        fieldErrors[field] = issue.message;
      }
    }
    return { error: "Check the highlighted fields.", fieldErrors };
  }

  let sessionCookie: string;
  try {
    const result = await signInAdminWithPassword(parsed.data.email, parsed.data.password);
    sessionCookie = result.sessionCookie;
  } catch (error) {
    if (error instanceof AdminSignInError) {
      return { error: error.message, fieldErrors: {} };
    }
    return { error: "Couldn't sign in. Try again.", fieldErrors: {} };
  }

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(ADMIN_SESSION_DURATION_MS / 1000),
  });

  redirect("/");
}

export async function signOutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_SESSION_COOKIE);
  redirect("/login");
}
