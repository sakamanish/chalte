import { Suspense } from "react";
import { redirect } from "next/navigation";

import { BrandMark } from "@/components/BrandMark";
import { getAdminSession } from "@/lib/admin-auth";

import { LoginForm } from "./login-form";

export const metadata = {
  title: "Admin sign in · Chalte",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-brand-warm px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <BrandMark />
        </div>
        <section
          aria-labelledby="login-title"
          className="rounded-2xl border border-brand-border bg-brand-surface p-6 shadow-[0_8px_24px_rgba(23,43,77,0.08)]"
        >
          <p className="text-xs font-bold tracking-[0.12em] text-brand-orange-strong uppercase">
            Admin
          </p>
          <h1 id="login-title" className="mt-1 text-2xl font-extrabold tracking-tight text-brand-navy">
            Sign in to review member verifications
          </h1>
          <p className="mt-2 text-sm text-brand-muted">
            Use a Firebase Auth email/password account that has the admin claim.
          </p>
          <Suspense
            fallback={
              <div className="mt-6 space-y-4" aria-hidden="true">
                <span className="block h-[70px] rounded-lg bg-brand-border/70" />
                <span className="block h-[70px] rounded-lg bg-brand-border/70" />
                <span className="block h-12 rounded-xl bg-brand-border" />
              </div>
            }
          >
            <LoginGate />
          </Suspense>
        </section>
        <p className="mt-4 text-center text-xs text-brand-muted">
          Access is limited to accounts granted the admin claim on the server.
        </p>
      </div>
    </main>
  );
}

async function LoginGate() {
  const session = await getAdminSession();
  if (session) {
    redirect("/");
  }
  return <LoginForm />;
}
