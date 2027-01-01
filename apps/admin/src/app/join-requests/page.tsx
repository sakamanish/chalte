import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { PaginationLink, StatusPill, statusLabel } from "@/components/Formatters";
import { ReasonActionForm } from "@/components/ReasonActionForm";
import { ListSkeleton } from "@/components/Skeletons";
import { getAdminSession } from "@/lib/admin-auth";
import { firstParam, listHref } from "@/lib/admin-common";
import { formatDateTime } from "@/lib/format";
import {
  REQUEST_STATUS_FILTERS,
  listJoinRequests,
  type RequestStatusFilter,
} from "@/lib/join-requests-admin";

import { cancelJoinRequestAction } from "./actions";

export const metadata = {
  title: "Join requests · Chalte Admin",
};

const FILTER_LABELS: Record<RequestStatusFilter, string> = {
  all: "All",
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export default function JoinRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; status?: string | string[]; page?: string | string[]; done?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <JoinRequestsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function JoinRequestsContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; status?: string | string[]; page?: string | string[]; done?: string | string[] }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const rawStatus = firstParam(params.status);
  const status: RequestStatusFilter = (REQUEST_STATUS_FILTERS as readonly string[]).includes(rawStatus)
    ? (rawStatus as RequestStatusFilter)
    : "all";
  const token = firstParam(params.page);
  const done = firstParam(params.done);
  const result = await listJoinRequests({ q, status, token });

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? null} active="joinRequests" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <section aria-labelledby="page-title">
          <h1 id="page-title" className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            Join requests
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-brand-muted sm:text-base">
            Search by ride ID, member name or member ID. Pending requests can be cancelled by an admin; accepted and rejected requests are kept as history.
          </p>
        </section>

        {done === "cancelled" ? (
          <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">
            Join request cancelled.
          </p>
        ) : null}

        <form method="get" action="/join-requests" className="mt-5 flex flex-wrap gap-2" role="search">
          <input type="hidden" name="status" value={status} />
          <label className="sr-only" htmlFor="request-search">
            Search join requests
          </label>
          <input
            id="request-search"
            name="q"
            defaultValue={q}
            placeholder="Ride ID, member name or member ID"
            className="min-w-[220px] flex-1 rounded-lg border border-brand-border-strong bg-white px-3.5 py-2 text-sm text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
          />
          <button type="submit" className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
            Search
          </button>
          {q ? (
            <Link href={listHref("/join-requests", { status: status === "all" ? "" : status })} className="rounded-lg border border-brand-border-strong px-4 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface">
              Clear
            </Link>
          ) : null}
        </form>

        <nav aria-label="Request status" className="mt-4 flex flex-wrap gap-1.5">
          {REQUEST_STATUS_FILTERS.map((option) => {
            const isActive = option === status;
            return (
              <Link
                key={option}
                href={listHref("/join-requests", { status: option === "all" ? "" : option, q })}
                aria-current={isActive ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                  isActive ? "bg-brand-orange-soft text-brand-orange-strong" : "text-brand-navy-soft hover:bg-brand-muted-surface"
                }`}
              >
                {FILTER_LABELS[option]}
              </Link>
            );
          })}
        </nav>

        <section aria-live="polite" className="mt-5">
          {result.loadError ? (
            <ErrorPanel title="Join requests didn't load" message={result.loadError} retryHref={listHref("/join-requests", { q, status: status === "all" ? "" : status })} />
          ) : result.requests.length === 0 ? (
            <EmptyState
              title={q || status !== "all" ? "No join requests match these filters" : "No join requests yet"}
              message="Try a different search term or status filter."
              actionHref="/join-requests"
              actionLabel="View all requests"
            />
          ) : (
            <>
              <ul className="space-y-3">
                {result.requests.map((request) => (
                  <li key={request.id} className="rounded-xl border border-brand-border bg-brand-surface p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-navy">
                          <Link href={`/members/${request.riderId}`} className="hover:underline">{request.riderName}</Link>
                          <span className="font-normal text-brand-muted"> → host </span>
                          <Link href={`/members/${request.driverId}`} className="hover:underline">{request.ride?.driverName ?? request.driverId}</Link>
                        </p>
                        <p className="mt-1 text-sm text-brand-navy-soft">
                          {request.ride ? (
                            <>
                              <Link href={`/rides/${request.ride.id}`} className="font-semibold text-brand-orange-strong hover:underline">
                                {request.ride.origin} → {request.ride.destination}
                              </Link>{" "}
                              · {formatDateTime(request.ride.departureAt)}
                            </>
                          ) : (
                            <Link href={`/rides/${request.rideId}`} className="font-mono text-xs text-brand-orange-strong hover:underline">{request.rideId}</Link>
                          )}
                        </p>
                        <p className="mt-1 text-sm text-brand-navy-soft">
                          {request.seatsRequested} seat(s) · ₹{request.contributionPerSeat}/seat · total ₹{request.totalContribution}
                        </p>
                        <p className="mt-1 text-xs text-brand-muted">
                          ID <span className="font-mono">{request.id}</span> · requested {formatDateTime(request.createdAt)} · updated {formatDateTime(request.updatedAt)} · responded {formatDateTime(request.respondedAt)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <StatusPill label={statusLabel(request.status)} tone={request.status === "accepted" ? "ok" : request.status === "pending" ? "warn" : "bad"} />
                          {request.cancelledByAdmin ? <StatusPill label="Cancelled by admin" tone="bad" /> : null}
                        </div>
                        <div className="flex flex-wrap justify-end gap-2 text-xs font-semibold">
                          <Link href={`/rides/${request.rideId}`} className="text-brand-orange-strong hover:underline">Ride details →</Link>
                          <Link href={`/members/${request.riderId}`} className="text-brand-orange-strong hover:underline">Rider →</Link>
                          <Link href={`/members/${request.driverId}`} className="text-brand-orange-strong hover:underline">Host →</Link>
                        </div>
                        {request.status === "pending" ? (
                          <ReasonActionForm
                            action={cancelJoinRequestAction}
                            fields={{ requestId: request.id }}
                            submitLabel="Cancel request"
                            confirmLabel="Confirm cancellation"
                            prompt="Cancel this pending request? The rider can send a new request while the ride is still open."
                            withReason
                            reasonLabel="Reason (internal)"
                          />
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <PaginationLink path="/join-requests" params={{ q, status: status === "all" ? "" : status }} page={result.page} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
