import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { PaginationLink, StatusPill, statusLabel } from "@/components/Formatters";
import { ListSkeleton } from "@/components/Skeletons";
import { getAdminSession } from "@/lib/admin-auth";
import { firstParam, listHref } from "@/lib/admin-common";
import { formatDateTime } from "@/lib/format";
import {
  REPORT_CATEGORIES,
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_FILTERS,
  REPORT_STATUS_LABELS,
  listReports,
  type ReportStatusFilter,
} from "@/lib/reports-admin";

export const metadata = {
  title: "Reports · Chalte Admin",
};

export default function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    status?: string | string[];
    category?: string | string[];
    page?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ReportsContent({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    status?: string | string[];
    category?: string | string[];
    page?: string | string[];
  }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const rawStatus = firstParam(params.status);
  const status: ReportStatusFilter = (REPORT_STATUS_FILTERS as readonly string[]).includes(rawStatus)
    ? (rawStatus as ReportStatusFilter)
    : "all";
  const rawCategory = firstParam(params.category);
  const category = (REPORT_CATEGORIES as readonly string[]).includes(rawCategory) ? rawCategory : "all";
  const token = firstParam(params.page);
  const result = await listReports({ q, status, category, token });
  const filterParams = {
    q,
    status: status === "all" ? "" : status,
    category: category === "all" ? "" : category,
  };

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? null} active="reports" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <section aria-labelledby="page-title">
          <h1 id="page-title" className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            Reports
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-brand-muted sm:text-base">
            Member reports are private to admins and the reporter. Open a report to review it, add an internal note and record a decision.
          </p>
        </section>

        <form method="get" action="/reports" className="mt-5 flex flex-wrap gap-2" role="search">
          <input type="hidden" name="status" value={status} />
          <input type="hidden" name="category" value={category} />
          <label className="sr-only" htmlFor="report-search">
            Search reports
          </label>
          <input
            id="report-search"
            name="q"
            defaultValue={q}
            placeholder="Report ID or member ID"
            className="min-w-[220px] flex-1 rounded-lg border border-brand-border-strong bg-white px-3.5 py-2 text-sm text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
          />
          <button type="submit" className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
            Search
          </button>
          {q ? (
            <Link href={listHref("/reports", { status: status === "all" ? "" : status, category: category === "all" ? "" : category })} className="rounded-lg border border-brand-border-strong px-4 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface">
              Clear
            </Link>
          ) : null}
        </form>

        <nav aria-label="Report status" className="mt-4 flex flex-wrap gap-1.5">
          {REPORT_STATUS_FILTERS.map((option) => {
            const isActive = option === status;
            return (
              <Link
                key={option}
                href={listHref("/reports", { status: option === "all" ? "" : option, category: category === "all" ? "" : category, q })}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${isActive ? "bg-brand-orange-soft text-brand-orange-strong" : "text-brand-navy-soft hover:bg-brand-muted-surface"}`}
              >
                {option === "all" ? "All" : REPORT_STATUS_LABELS[option] ?? option}
              </Link>
            );
          })}
        </nav>

        <nav aria-label="Report category" className="mt-3 flex flex-wrap gap-1.5">
          {["all", ...REPORT_CATEGORIES].map((option) => {
            const isActive = option === category;
            return (
              <Link
                key={option}
                href={listHref("/reports", { status: status === "all" ? "" : status, category: option === "all" ? "" : option, q })}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  isActive ? "border-brand-orange bg-brand-orange-soft text-brand-orange-strong" : "border-brand-border text-brand-navy-soft hover:bg-brand-muted-surface"
                }`}
              >
                {option === "all" ? "All categories" : REPORT_CATEGORY_LABELS[option] ?? option}
              </Link>
            );
          })}
        </nav>

        <section aria-live="polite" className="mt-5">
          {result.loadError ? (
            <ErrorPanel title="Reports didn't load" message={result.loadError} retryHref={listHref("/reports", filterParams)} />
          ) : result.reports.length === 0 ? (
            <EmptyState
              title={q || status !== "all" || category !== "all" ? "No reports match these filters" : "No reports yet"}
              message="Reports filed from the Chalte app appear here for review."
              actionHref="/reports"
              actionLabel="View all reports"
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-brand-border bg-brand-surface">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-brand-muted-surface text-xs uppercase tracking-wide text-brand-muted">
                    <tr>
                      <th className="px-4 py-3">Report</th>
                      <th className="px-4 py-3">Reporter</th>
                      <th className="px-4 py-3">Reported</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Filed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {result.reports.map((report) => (
                      <tr key={report.id} className="hover:bg-brand-muted-surface/60">
                        <td className="px-4 py-3">
                          <Link href={`/reports/${report.id}`} className="font-semibold text-brand-navy hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
                            Open report
                          </Link>
                          <p className="font-mono text-xs text-brand-muted">{report.id}</p>
                        </td>
                        <td className="px-4 py-3"><Link href={`/members/${report.reporterId}`} className="text-brand-navy-soft hover:underline">{report.reporterId}</Link></td>
                        <td className="px-4 py-3"><Link href={`/members/${report.reportedId}`} className="text-brand-navy-soft hover:underline">{report.reportedId}</Link></td>
                        <td className="px-4 py-3 text-brand-navy-soft">{REPORT_CATEGORY_LABELS[report.category] ?? report.category}</td>
                        <td className="px-4 py-3">
                          <StatusPill label={REPORT_STATUS_LABELS[report.status] ?? statusLabel(report.status)} tone={report.status === "resolved" ? "ok" : report.status === "dismissed" ? "bad" : "warn"} />
                        </td>
                        <td className="px-4 py-3 text-brand-muted">{formatDateTime(report.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationLink path="/reports" params={filterParams} page={result.page} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
