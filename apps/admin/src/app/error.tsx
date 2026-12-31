"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-brand-warm px-4 py-10">
      <div role="alert" className="w-full max-w-md rounded-2xl border border-brand-error/30 bg-brand-surface p-6 shadow-sm">
        <h1 className="text-xl font-extrabold text-brand-navy">Something went wrong</h1>
        <p className="mt-2 text-sm text-brand-muted">
          The admin screen couldn&apos;t load. Try again, or sign in again if the problem continues.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={reset}
            className="inline-flex flex-1 justify-center rounded-xl bg-brand-orange-strong px-4 py-2.5 text-sm font-bold text-white hover:bg-[#a8370a] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy"
          >
            Try again
          </button>
          <Link
            href="/login"
            className="inline-flex flex-1 justify-center rounded-xl border border-brand-border-strong px-4 py-2.5 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
          >
            Go to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
