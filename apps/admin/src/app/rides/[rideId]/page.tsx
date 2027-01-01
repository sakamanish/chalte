import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { ReasonActionForm } from "@/components/ReasonActionForm";
import { StatusPill, statusLabel } from "@/components/Formatters";
import { DetailSkeleton } from "@/components/Skeletons";
import { getAdminSession } from "@/lib/admin-auth";
import { formatDateTime, orDash } from "@/lib/format";
import { getRideDetail } from "@/lib/rides-admin";

import { cancelRideAction } from "../actions";

export const metadata = {
  title: "Ride · Chalte Admin",
};

export default function RideDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ rideId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <RideDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function RideDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ rideId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const { rideId } = await params;
  const doneRaw = (await searchParams).done;
  const done = Array.isArray(doneRaw) ? doneRaw[0] : doneRaw;
  const result = await getRideDetail(rideId);

  if (result.loadError) {
    return (
      <div className="min-h-screen bg-brand-warm">
        <AdminHeader email={session.email ?? null} active="rides" />
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <ErrorPanel title="Ride didn't load" message={result.loadError} retryHref={`/rides/${rideId}`} />
        </main>
      </div>
    );
  }
  if (!result.ride) notFound();
  const ride = result.ride;
  const canCancel = ride.status === "published" || ride.status === "in_progress";

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? null} active="rides" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <Link href="/rides" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-navy-soft hover:text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
          <span aria-hidden="true">←</span> All rides
        </Link>

        {done === "cancelled" ? (
          <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">
            Ride cancelled. Pending requests for this ride were cancelled too.
          </p>
        ) : null}

        <section className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
              {ride.origin} → {ride.destination}
            </h1>
            <p className="mt-1 font-mono text-sm text-brand-muted">{ride.id}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <StatusPill label={statusLabel(ride.status)} tone={ride.status === "completed" ? "ok" : ride.status === "cancelled" ? "bad" : "warn"} />
              {ride.cancelledByAdmin ? <StatusPill label="Cancelled by admin" tone="bad" /> : null}
            </div>
          </div>
          {canCancel ? (
            <ReasonActionForm
              action={cancelRideAction}
              fields={{ rideId: ride.id }}
              submitLabel="Cancel ride (admin)"
              confirmLabel="Confirm cancellation"
              prompt={`Cancel this ${statusLabel(ride.status).toLowerCase()} ride? Pending requests are cancelled; accepted requests and seats history are kept.`}
              withReason
              reasonLabel="Reason (internal)"
            />
          ) : null}
        </section>

        {ride.adminCancellationReason ? (
          <p className="mt-3 rounded-lg border border-brand-border bg-brand-surface px-3.5 py-2.5 text-sm text-brand-navy-soft">
            Admin cancellation reason: {ride.adminCancellationReason}
          </p>
        ) : null}

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
            <h2 className="text-base font-extrabold text-brand-navy">Ride details</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div><dt className="font-semibold text-brand-muted">Host</dt><dd className="text-brand-navy">{ride.driverName} {ride.driverId ? <Link href={`/members/${ride.driverId}`} className="font-semibold text-brand-orange-strong hover:underline">View member →</Link> : null}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Host phone</dt><dd className="text-brand-navy">{orDash(result.host?.phone)}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Departure</dt><dd className="text-brand-navy">{formatDateTime(ride.departureAt)}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Seats</dt><dd className="text-brand-navy">{ride.seatsAvailable} available of {ride.seatsTotal}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Contribution per seat</dt><dd className="text-brand-navy">₹{ride.expensePerSeat}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Vehicle</dt><dd className="text-brand-navy">{orDash(ride.vehicleSummary)}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Host notes</dt><dd className="text-brand-navy">{orDash(ride.notes)}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Published</dt><dd className="text-brand-navy">{formatDateTime(ride.createdAt)}</dd></div>
            </dl>
          </section>

          <div className="space-y-6 lg:col-span-2">
            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Join requests ({result.requests.length})</h2>
              {result.requests.length === 0 ? (
                <p className="mt-2 text-sm text-brand-muted">No join requests for this ride yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-brand-border text-sm">
                  {result.requests.map((request) => (
                    <li key={request.id} className="py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/members/${request.riderId}`} className="font-semibold text-brand-navy hover:underline">
                          {request.riderName}
                        </Link>
                        <StatusPill label={statusLabel(request.status)} tone={request.status === "accepted" ? "ok" : request.status === "pending" ? "warn" : "bad"} />
                        {request.cancelledByAdmin ? <StatusPill label="Cancelled by admin" tone="bad" /> : null}
                      </div>
                      <p className="mt-1 text-brand-navy-soft">
                        {request.seatsRequested} seat(s) · ₹{request.contributionPerSeat}/seat · total ₹{request.totalContribution}
                      </p>
                      <p className="text-xs text-brand-muted">
                        Requested {formatDateTime(request.createdAt)} · updated {formatDateTime(request.updatedAt)} · responded {formatDateTime(request.respondedAt)}
                      </p>
                      {request.status === "pending" ? (
                        <Link href={`/join-requests?q=${encodeURIComponent(request.id)}`} className="mt-1 inline-block text-xs font-semibold text-brand-orange-strong hover:underline">
                          Open in join requests →
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Ride reviews</h2>
              {result.reviews.length === 0 ? (
                <p className="mt-2 text-sm text-brand-muted">No reviews for this ride.</p>
              ) : (
                <ul className="mt-3 divide-y divide-brand-border text-sm">
                  {result.reviews.map((review) => (
                    <li key={review.id} className="py-2">
                      <p className="font-semibold text-brand-navy">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)} · {review.authorName}</p>
                      {review.comment ? <p className="text-brand-navy-soft">{review.comment}</p> : null}
                      <p className="text-xs text-brand-muted">{formatDateTime(review.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Audit history</h2>
              {result.audit.length === 0 ? (
                <EmptyState title="No admin actions for this ride" message="Administrative cancellations appear here." />
              ) : (
                <ul className="mt-3 divide-y divide-brand-border text-sm">
                  {result.audit.map((row) => (
                    <li key={row.id} className="py-2">
                      <p className="font-semibold text-brand-navy">{row.action}</p>
                      <p className="text-brand-navy-soft">{row.summary ?? "—"}</p>
                      <p className="text-xs text-brand-muted">{formatDateTime(row.createdAt)} · {row.actorEmail ?? row.actorId ?? "system"}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
