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
  RIDE_STATUS_FILTERS,
  listRides,
  type RideStatusFilter,
} from "@/lib/rides-admin";

export const metadata = {
  title: "Rides · Chalte Admin",
};

const FILTER_LABELS: Record<RideStatusFilter, string> = {
  all: "All",
  published: "Published",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export default function RidesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; status?: string | string[]; page?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <RidesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RidesContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; status?: string | string[]; page?: string | string[] }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const rawStatus = firstParam(params.status);
  const status: RideStatusFilter = (RIDE_STATUS_FILTERS as readonly string[]).includes(rawStatus)
    ? (rawStatus as RideStatusFilter)
    : "all";
  const token = firstParam(params.page);
  const result = await listRides({ q, status, token });

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? null} active="rides" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <section aria-labelledby="page-title">
          <h1 id="page-title" className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            Rides
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-brand-muted sm:text-base">
            Search by ride ID, host, origin or destination, then open a ride for requests, reviews and moderation.
          </p>
        </section>

        <form method="get" action="/rides" className="mt-5 flex flex-wrap gap-2" role="search">
          <input type="hidden" name="status" value={status} />
          <label className="sr-only" htmlFor="ride-search">
            Search rides
          </label>
          <input
            id="ride-search"
            name="q"
            defaultValue={q}
            placeholder="Ride ID, host name or ID, city"
            className="min-w-[220px] flex-1 rounded-lg border border-brand-border-strong bg-white px-3.5 py-2 text-sm text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
          />
          <button type="submit" className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
            Search
          </button>
          {q ? (
            <Link href={listHref("/rides", { status: status === "all" ? "" : status })} className="rounded-lg border border-brand-border-strong px-4 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface">
              Clear
            </Link>
          ) : null}
        </form>

        <nav aria-label="Ride status" className="mt-4 flex flex-wrap gap-1.5">
          {RIDE_STATUS_FILTERS.map((option) => {
            const isActive = option === status;
            return (
              <Link
                key={option}
                href={listHref("/rides", { status: option === "all" ? "" : option, q })}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                  isActive
                    ? "bg-brand-orange-soft text-brand-orange-strong"
                    : "text-brand-navy-soft hover:bg-brand-muted-surface"
                }`}
              >
                {FILTER_LABELS[option]}
              </Link>
            );
          })}
        </nav>

        <section aria-live="polite" className="mt-5">
          {result.loadError ? (
            <ErrorPanel title="Rides didn't load" message={result.loadError} retryHref={listHref("/rides", { q, status: status === "all" ? "" : status })} />
          ) : result.rides.length === 0 ? (
            <EmptyState
              title={q || status !== "all" ? "No rides match these filters" : "No rides yet"}
              message="Try a different search term or status filter."
              actionHref="/rides"
              actionLabel="View all rides"
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-brand-border bg-brand-surface">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-brand-muted-surface text-xs uppercase tracking-wide text-brand-muted">
                    <tr>
                      <th className="px-4 py-3">Route</th>
                      <th className="px-4 py-3">Host</th>
                      <th className="px-4 py-3">Departure</th>
                      <th className="px-4 py-3">Seats</th>
                      <th className="px-4 py-3">Contribution</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {result.rides.map((ride) => (
                      <tr key={ride.id} className="hover:bg-brand-muted-surface/60">
                        <td className="px-4 py-3">
                          <Link href={`/rides/${ride.id}`} className="font-semibold text-brand-navy hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
                            {ride.origin} → {ride.destination}
                          </Link>
                          <p className="font-mono text-xs text-brand-muted">{ride.id}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Link href={`/members/${ride.driverId}`} className="text-brand-navy-soft hover:underline">
                            {ride.driverName}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-brand-muted">{formatDateTime(ride.departureAt)}</td>
                        <td className="px-4 py-3 text-brand-navy-soft">
                          {ride.seatsAvailable}/{ride.seatsTotal} left
                        </td>
                        <td className="px-4 py-3 text-brand-navy-soft">₹{ride.expensePerSeat}</td>
                        <td className="px-4 py-3">
                          <StatusPill label={statusLabel(ride.status)} tone={ride.status === "completed" ? "ok" : ride.status === "cancelled" ? "bad" : "warn"} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationLink path="/rides" params={{ q, status: status === "all" ? "" : status }} page={result.page} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
