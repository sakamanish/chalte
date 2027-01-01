import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { StatusPill } from "@/components/Formatters";
import { ReportDecisionForm } from "@/components/ReportDecisionForm";
import { DetailSkeleton } from "@/components/Skeletons";
import { getAdminSession } from "@/lib/admin-auth";
import { formatDateTime, formatPhone, orDash } from "@/lib/format";
import { REPORT_TRANSITIONS } from "@/lib/moderation";
import {
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
  getReportDetail,
} from "@/lib/reports-admin";

import { reportDecisionAction } from "../actions";

export const metadata = {
  title: "Report · Chalte Admin",
};

export default function ReportDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ReportDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ReportDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const { reportId } = await params;
  const doneRaw = (await searchParams).done;
  const done = Array.isArray(doneRaw) ? doneRaw[0] : doneRaw;
  const result = await getReportDetail(reportId);

  if (result.loadError) {
    return (
      <div className="min-h-screen bg-brand-warm">
        <AdminHeader email={session.email ?? null} active="reports" />
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <ErrorPanel title="Report didn't load" message={result.loadError} retryHref={`/reports/${reportId}`} />
        </main>
      </div>
    );
  }
  if (!result.report) notFound();
  const report = result.report;
  const allowed = [report.status, ...(REPORT_TRANSITIONS[report.status] ?? [])].filter(
    (value, index, list) => list.indexOf(value) === index,
  );
  const statusOptions = allowed.map((value) => ({
    value,
    label: REPORT_STATUS_LABELS[value] ?? value,
  }));

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? null} active="reports" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <Link href="/reports" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-navy-soft hover:text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
          <span aria-hidden="true">←</span> All reports
        </Link>

        {done === "updated" ? (
          <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">
            Report updated.
          </p>
        ) : null}

        <section className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
              {REPORT_CATEGORY_LABELS[report.category] ?? report.category}
            </h1>
            <p className="mt-1 font-mono text-sm text-brand-muted">{report.id}</p>
            <div className="mt-2">
              <StatusPill
                label={REPORT_STATUS_LABELS[report.status] ?? report.status}
                tone={report.status === "resolved" ? "ok" : report.status === "dismissed" ? "bad" : "warn"}
              />
            </div>
          </div>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">What was reported</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-brand-navy">{orDash(report.description)}</p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-semibold text-brand-muted">Reporter</dt>
                  <dd className="text-brand-navy">
                    <Link href={`/members/${report.reporterId}`} className="font-semibold text-brand-orange-strong hover:underline">
                      {result.reporter?.name ?? report.reporterId}
                    </Link>
                    <span className="block text-xs text-brand-muted">{formatPhone(result.reporter?.phone ?? null)}</span>
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-brand-muted">Reported member</dt>
                  <dd className="text-brand-navy">
                    <Link href={`/members/${report.reportedId}`} className="font-semibold text-brand-orange-strong hover:underline">
                      {result.reported?.name ?? report.reportedId}
                    </Link>
                    <span className="block text-xs text-brand-muted">{formatPhone(result.reported?.phone ?? null)}</span>
                    {result.reported && !result.reported.isActive ? (
                      <span className="mt-1 inline-block"><StatusPill label="Suspended" tone="bad" /></span>
                    ) : null}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-brand-muted">Linked ride</dt>
                  <dd className="text-brand-navy">
                    {report.rideId ? (
                      <Link href={`/rides/${report.rideId}`} className="font-semibold text-brand-orange-strong hover:underline">
                        {result.ride ? `${result.ride.origin} → ${result.ride.destination}` : report.rideId}
                      </Link>
                    ) : (
                      "Not linked to a ride"
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-brand-muted">Filed / updated</dt>
                  <dd className="text-brand-navy">{formatDateTime(report.createdAt)} · {formatDateTime(report.updatedAt)}</dd>
                </div>
              </dl>
            </section>

            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Review decision</h2>
              {report.reviewedAt ? (
                <p className="mt-1 text-xs text-brand-muted">
                  Last reviewed {formatDateTime(report.reviewedAt)} by {report.reviewedBy ?? "an admin"}
                </p>
              ) : null}
              <ReportDecisionForm
                action={reportDecisionAction}
                reportId={report.id}
                currentStatus={report.status}
                statusOptions={statusOptions}
                existingNote={report.adminNote}
              />
            </section>
          </div>

          <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
            <h2 className="text-base font-extrabold text-brand-navy">Audit history</h2>
            {result.audit.length === 0 ? (
              <EmptyState title="No admin actions on this report" message="Status changes and notes appear here." />
            ) : (
              <ul className="mt-3 divide-y divide-brand-border text-sm">
                {result.audit.map((row) => (
                  <li key={row.id} className="py-2">
                    <p className="font-semibold text-brand-navy">{row.action}</p>
                    <p className="text-brand-navy-soft">{row.summary ?? "—"}</p>
                    {row.reason ? <p className="text-xs text-brand-muted">Note: {row.reason}</p> : null}
                    <p className="text-xs text-brand-muted">{formatDateTime(row.createdAt)} · {row.actorEmail ?? row.actorId ?? "system"}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
