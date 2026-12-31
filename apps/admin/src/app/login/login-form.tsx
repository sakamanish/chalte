"use client";

import { useActionState } from "react";

import type { SignInState } from "@/lib/action-states";

import { signInAction } from "./actions";

const INITIAL_STATE: SignInState = { error: null, fieldErrors: {} };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signInAction, INITIAL_STATE);

  return (
    <form action={formAction} className="mt-6 space-y-4" noValidate>
      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-brand-error/30 bg-brand-error-soft px-3.5 py-2.5 text-sm font-medium text-brand-error"
        >
          {state.error}
        </p>
      ) : null}

      <div>
        <label htmlFor="admin-email" className="block text-sm font-semibold text-brand-navy">
          Admin email
        </label>
        <input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          required
          aria-invalid={state.fieldErrors.email ? true : undefined}
          aria-describedby={state.fieldErrors.email ? "admin-email-error" : undefined}
          className="mt-1.5 block w-full rounded-lg border border-brand-border-strong bg-brand-surface px-3.5 py-2.5 text-base text-brand-navy placeholder:text-brand-muted focus:border-brand-orange focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
          placeholder="admin@example.com"
        />
        {state.fieldErrors.email ? (
          <p id="admin-email-error" className="mt-1 text-sm text-brand-error">
            {state.fieldErrors.email}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="admin-password" className="block text-sm font-semibold text-brand-navy">
          Password
        </label>
        <input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={state.fieldErrors.password ? true : undefined}
          aria-describedby={state.fieldErrors.password ? "admin-password-error" : undefined}
          className="mt-1.5 block w-full rounded-lg border border-brand-border-strong bg-brand-surface px-3.5 py-2.5 text-base text-brand-navy placeholder:text-brand-muted focus:border-brand-orange focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
          placeholder="Your password"
        />
        {state.fieldErrors.password ? (
          <p id="admin-password-error" className="mt-1 text-sm text-brand-error">
            {state.fieldErrors.password}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange-strong px-4 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#a8370a] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {pending ? (
          <>
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
            />
            Signing in…
          </>
        ) : (
          "Sign in"
        )}
      </button>
    </form>
  );
}
