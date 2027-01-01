import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { StatusChip, STATUS_LABELS } from "@/components/StatusChip";
import { getAdminSession } from "@/lib/admin-auth";
import {
  DRIVER_STATUS_FILTERS,
  listDriverApplications,
  type DriverApplication,
  type DriverStatusFilter,
} from "@/lib/drivers";
import { formatDateTime, formatPhone, orDash } from "@/lib/format";

interface DriversOverviewProps {
  searchParams: Promise<{ status?: string | string[] }>;
}

function parseFilter(value: string | string[] | undefined): DriverStatusFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && (DRIVER_STATUS_FILTERS as string[]).includes(raw)
    ? (raw as DriverStatusFilter)
    : "all";
}

function filterLabel(filter: DriverStatusFilter): string {
  return filter === "all" ? "All" : STATUS_LABELS[filter];
}

export async function DriversOverview({ searchParams }: DriversOverviewProps) {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login");
  }

  const filter = parseFilter((await searchParams).status);
  const result = await listDriverApplications(filter);

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? session.token.phone_number ?? null} active="drivers" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <section aria-labelledby="page-title">
          <h1 id="page-title" className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            Driver verification
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-brand-muted sm:text-base">
            Review licence details and approve or reject member applications. Only verified members can
            publish rides.
          </p>
        </section>

        {result.loadError ? (
          <div className="mt-6">
            <ErrorPanel title="Member verifications didn't load" message={result.loadError} retryHref="/drivers" />
          </div>
        ) : (
          <>
            <nav aria-label="Filter member verifications by status" className="mt-5">
              <ul className="flex flex-wrap gap-2">
                {DRIVER_STATUS_FILTERS.map((item) => {
                  const active = item === filter;
                  return (
                    <li key={item}>
                      <Link
                        href={item === "all" ? "/drivers" : `/drivers?status=${item}`}
                        aria-current={active ? "page" : undefined}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange ${
                          active
                            ? "border-brand-navy bg-brand-navy text-white"
                            : "border-brand-border-strong bg-brand-surface text-brand-navy-soft hover:bg-brand-muted-surface"
                        }`}
                      >
                        {filterLabel(item)}
                        <span
                          className={`rounded-full px-1.5 text-xs font-bold ${
                            active ? "bg-white/20 text-white" : "bg-brand-border/70 text-brand-navy-soft"
                          }`}
                        >
                          {result.counts[item]}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <section aria-live="polite" className="mt-5">
              {result.applications.length === 0 ? (
                <EmptyState
                  title={
                    filter === "all"
                      ? "No member verifications yet"
                      : `No ${filterLabel(filter).toLowerCase()} applications`
                  }
                  message={
                    filter === "all"
                      ? "Applications appear here as soon as a member submits their licence in the Chalte app."
                      : "Try another status filter to see other applications."
                  }
                  actionHref={filter === "all" ? undefined : "/drivers"}
                  actionLabel={filter === "all" ? undefined : "View all applications"}
                />
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {result.applications.map((application) => (
                    <li key={application.uid}>
                      <DriverCard application={application} />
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

function DriverCard({ application }: { application: DriverApplication }) {
  const name = application.applicant?.name ?? "Unnamed member";
  const contact = [formatPhone(application.applicant?.phone ?? null), application.applicant?.email]
    .filter((value) => value && value !== "—")
    .join(" · ");
  const vehicle = application.vehicle;
  const vehicleSummary = vehicle
    ? [vehicle.make, vehicle.model].filter(Boolean).join(" ") || "—"
    : "—";

  return (
    <article className="flex h-full flex-col rounded-xl border border-brand-border bg-brand-surface p-4 shadow-[0_2px_8px_rgba(23,43,77,0.04)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-brand-navy">{name}</h2>
          <p className="mt-0.5 truncate text-sm text-brand-muted">{contact || "No contact details"}</p>
        </div>
        <StatusChip status={application.status} />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <div className="min-w-0">
          <dt className="text-xs font-semibold tracking-wide text-brand-muted uppercase">Licence</dt>
          <dd className="truncate font-medium text-brand-navy">{orDash(application.licenseNumber)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-semibold tracking-wide text-brand-muted uppercase">Vehicle</dt>
          <dd className="truncate font-medium text-brand-navy">
            {vehicleSummary}
            {vehicle?.registrationNumber ? ` · ${vehicle.registrationNumber}` : ""}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-semibold tracking-wide text-brand-muted uppercase">Submitted</dt>
          <dd className="text-brand-navy-soft">{formatDateTime(application.submittedAt)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-semibold tracking-wide text-brand-muted uppercase">Seats</dt>
          <dd className="text-brand-navy-soft">{orDash(vehicle?.passengerSeats)}</dd>
        </div>
      </dl>

      <div className="mt-4 border-t border-brand-border pt-3">
        <Link
          href={`/drivers/${application.uid}`}
          className="inline-flex items-center gap-1 text-sm font-bold text-brand-orange-strong hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
        >
          {application.status === "pending" ? "Review application" : "View application"}
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
