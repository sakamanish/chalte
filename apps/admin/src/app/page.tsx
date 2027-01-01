import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { StatusPill } from "@/components/Formatters";
import { ListSkeleton } from "@/components/Skeletons";
import { getAdminSession } from "@/lib/admin-auth";
import { formatDateTime } from "@/lib/format";
import { getOverview } from "@/lib/overview-admin";

export const metadata = {
  title: "Overview · Chalte Admin",
};

async function OverviewContent() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login");
  }
  const result = await getOverview();

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? session.token.phone_number ?? null} active="overview" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <section aria-labelledby="page-title">
          <h1 id="page-title" className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            Operations overview
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-brand-muted sm:text-base">
            Platform counts and the latest administrative actions. Open a card to review the matching list.
          </p>
        </section>

        {result.loadError ? (
          <div className="mt-6">
            <ErrorPanel title="Dashboard didn't load" message={result.loadError} retryHref="/" />
          </div>
        ) : (
          <>
            <section aria-label="Platform counts" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {result.stats.map((stat) => (
                <Link
                  key={stat.label}
                  href={stat.href}
                  className="block rounded-xl border border-brand-border bg-brand-surface p-4 transition-colors hover:border-brand-border-strong hover:bg-brand-muted-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                >
                  <span className="block text-sm font-semibold text-brand-muted">{stat.label}</span>
                  <span className="mt-1 block text-2xl font-extrabold text-brand-navy">
                    {stat.value === null ? "—" : stat.value.toLocaleString("en-IN")}
                  </span>
                  <span className="mt-1 block text-xs text-brand-muted">{stat.hint}</span>
                </Link>
              ))}
            </section>

            <section aria-labelledby="recent-actions" className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="recent-actions" className="text-lg font-extrabold text-brand-navy">
                  Recent admin actions
                </h2>
                <Link
                  href="/audit-logs"
                  className="text-sm font-semibold text-brand-orange-strong hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                >
                  View full audit log →
                </Link>
              </div>
              {result.recentAudit.length === 0 ? (
                <div className="mt-3">
                  <EmptyState
                    title="No admin actions yet"
                    message="Verification decisions, suspensions, ride cancellations and report decisions appear here."
                  />
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-brand-border rounded-xl border border-brand-border bg-brand-surface">
                  {result.recentAudit.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-start gap-2 p-4">
                      <StatusPill label={row.action} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-brand-navy">{row.summary ?? "—"}</p>
                        <p className="text-xs text-brand-muted">
                          {formatDateTime(row.createdAt)} · {row.actorEmail ?? row.actorId ?? "system"}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <OverviewContent />
    </Suspense>
  );
}
