import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { PaginationLink, StatusPill } from "@/components/Formatters";
import { ListSkeleton } from "@/components/Skeletons";
import { getAdminSession } from "@/lib/admin-auth";
import { firstParam, listHref } from "@/lib/admin-common";
import {
  AUDIT_ACTION_FILTERS,
  listAuditLogs,
  type AuditActionFilter,
} from "@/lib/audit-logs-admin";
import { formatDateTime } from "@/lib/format";

export const metadata = {
  title: "Audit log · Chalte Admin",
};

const GROUP_LABELS: Record<AuditActionFilter, string> = {
  all: "All actions",
  member: "Member suspension",
  ride: "Ride moderation",
  joinRequest: "Join requests",
  report: "Reports",
  driver: "Driver verification",
};

function targetHref(row: { targetType: string | null; targetId: string | null }): string | null {
  if (!row.targetId) return null;
  if (row.targetType === "member" || row.targetType === "driver") return `/members/${row.targetId}`;
  if (row.targetType === "ride") return `/rides/${row.targetId}`;
  if (row.targetType === "report") return `/reports/${row.targetId}`;
  if (row.targetType === "joinRequest") return `/join-requests?q=${encodeURIComponent(row.targetId)}`;
  return null;
}

export default function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string | string[]; page?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <AuditLogsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AuditLogsContent({
  searchParams,
}: {
  searchParams: Promise<{ group?: string | string[]; page?: string | string[] }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const params = await searchParams;
  const rawGroup = firstParam(params.group);
  const group: AuditActionFilter = (AUDIT_ACTION_FILTERS as readonly string[]).includes(rawGroup)
    ? (rawGroup as AuditActionFilter)
    : "all";
  const token = firstParam(params.page);
  const result = await listAuditLogs({ group, token });

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? null} active="auditLogs" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <section aria-labelledby="page-title">
          <h1 id="page-title" className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            Audit log
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-brand-muted sm:text-base">
            Every administrative action is recorded with who did it, when, on what and why. Entries are read-only.
          </p>
        </section>

        <nav aria-label="Audit action group" className="mt-4 flex flex-wrap gap-1.5">
          {AUDIT_ACTION_FILTERS.map((option) => {
            const isActive = option === group;
            return (
              <Link
                key={option}
                href={listHref("/audit-logs", { group: option === "all" ? "" : option })}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${isActive ? "bg-brand-orange-soft text-brand-orange-strong" : "text-brand-navy-soft hover:bg-brand-muted-surface"}`}
              >
                {GROUP_LABELS[option]}
              </Link>
            );
          })}
        </nav>

        <section aria-live="polite" className="mt-5">
          {result.loadError ? (
            <ErrorPanel title="Audit log didn't load" message={result.loadError} retryHref={listHref("/audit-logs", { group: group === "all" ? "" : group })} />
          ) : result.rows.length === 0 ? (
            <EmptyState
              title="No admin actions recorded"
              message="Verification decisions, suspensions, ride cancellations and report decisions are logged here."
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-brand-border bg-brand-surface">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-brand-muted-surface text-xs uppercase tracking-wide text-brand-muted">
                    <tr>
                      <th className="px-4 py-3">When</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Target</th>
                      <th className="px-4 py-3">Summary and reason</th>
                      <th className="px-4 py-3">Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {result.rows.map((row) => {
                      const href = targetHref(row);
                      return (
                        <tr key={row.id} className="align-top">
                          <td className="whitespace-nowrap px-4 py-3 text-brand-muted">{formatDateTime(row.createdAt)}</td>
                          <td className="px-4 py-3"><StatusPill label={row.action} /></td>
                          <td className="px-4 py-3">
                            <span className="text-xs font-semibold text-brand-navy-soft">{row.targetType ?? "—"}</span>
                            {row.targetId ? (
                              <span className="block font-mono text-xs text-brand-navy">
                                {href ? <Link href={href} className="hover:underline">{row.targetId}</Link> : row.targetId}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-brand-navy">{row.summary ?? "—"}</p>
                            {row.previousStatus || row.nextStatus ? (
                              <p className="text-xs font-semibold text-brand-navy-soft">
                                Status: {row.previousStatus ?? "—"} → {row.nextStatus ?? "—"}
                              </p>
                            ) : null}
                            {row.reason ? <p className="text-xs text-brand-muted">Reason: {row.reason}</p> : null}
                          </td>
                          <td className="px-4 py-3 text-brand-navy-soft">{row.actorEmail ?? row.actorId ?? "system"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationLink path="/audit-logs" params={{ group: group === "all" ? "" : group }} page={result.page} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
