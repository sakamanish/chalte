import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { ReasonActionForm } from "@/components/ReasonActionForm";
import { StatusPill, statusLabel } from "@/components/Formatters";
import { DetailSkeleton } from "@/components/Skeletons";
import { getAdminSession } from "@/lib/admin-auth";
import { formatDateTime, formatPhone, orDash } from "@/lib/format";
import { getMemberDetail } from "@/lib/members-admin";
import { REPORT_CATEGORY_LABELS, REPORT_STATUS_LABELS } from "@/lib/reports-admin";

import { memberSuspensionAction } from "../actions";

export const metadata = {
  title: "Member · Chalte Admin",
};

const DONE_MESSAGES: Record<string, string> = {
  suspended: "Member suspended. Publishing rides and new join requests are now blocked.",
  reactivated: "Member reactivated.",
};

export default function MemberDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ memberId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <MemberDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MemberDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ memberId: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const { memberId } = await params;
  const doneRaw = (await searchParams).done;
  const done = Array.isArray(doneRaw) ? doneRaw[0] : doneRaw;
  const result = await getMemberDetail(memberId);

  if (result.loadError) {
    return (
      <div className="min-h-screen bg-brand-warm">
        <AdminHeader email={session.email ?? null} active="members" />
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <ErrorPanel title="Member didn't load" message={result.loadError} retryHref={`/members/${memberId}`} />
        </main>
      </div>
    );
  }
  if (!result.member) notFound();
  const member = result.member;
  const isSelf = member.uid === session.uid;

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? null} active="members" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <Link href="/members" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-navy-soft hover:text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
          <span aria-hidden="true">←</span> All members
        </Link>

        {done && DONE_MESSAGES[done] ? (
          <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">
            {DONE_MESSAGES[done]}
          </p>
        ) : null}

        <section className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
              {member.name ?? "Unnamed member"}
            </h1>
            <p className="mt-1 font-mono text-sm text-brand-muted">{member.uid}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {member.isActive ? <StatusPill label="Active" tone="ok" /> : <StatusPill label="Suspended" tone="bad" />}
              {result.driver ? (
                <StatusPill label={`Driver: ${statusLabel(result.driver.status)}`} tone={result.driver.status === "approved" ? "ok" : result.driver.status === "pending" ? "warn" : "bad"} />
              ) : null}
            </div>
          </div>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <section className="rounded-xl border border-brand-border bg-brand-surface p-4 lg:col-span-1">
            <h2 className="text-base font-extrabold text-brand-navy">Account</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div><dt className="font-semibold text-brand-muted">Phone</dt><dd className="text-brand-navy">{formatPhone(member.phone)}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Email</dt><dd className="break-all text-brand-navy">{orDash(member.email)}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Gender</dt><dd className="text-brand-navy">{orDash(member.gender)}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Role</dt><dd className="text-brand-navy">{orDash(member.role)}</dd></div>
              <div><dt className="font-semibold text-brand-muted">Joined</dt><dd className="text-brand-navy">{formatDateTime(member.createdAt)}</dd></div>
              {!member.isActive ? (
                <div>
                  <dt className="font-semibold text-brand-muted">Suspension</dt>
                  <dd className="text-brand-navy">{orDash(member.suspensionReason)}</dd>
                  <dd className="text-xs text-brand-muted">{formatDateTime(member.suspendedAt)}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-4 border-t border-brand-border pt-4">
              <h2 className="text-base font-extrabold text-brand-navy">Account controls</h2>
              {isSelf ? (
                <p className="mt-2 text-sm text-brand-muted">You can&apos;t change your own admin account from here.</p>
              ) : member.isActive ? (
                <div className="mt-2">
                  <ReasonActionForm
                    action={memberSuspensionAction}
                    fields={{ uid: member.uid, decision: "suspend" }}
                    submitLabel="Suspend member"
                    confirmLabel="Confirm suspension"
                    prompt="Suspend this member? They can't publish rides or send new join requests. Existing rides and requests are kept."
                    withReason
                    reasonLabel="Reason for suspension (internal, shown to admins)"
                    reasonRequired
                  />
                </div>
              ) : (
                <div className="mt-2">
                  <ReasonActionForm
                    action={memberSuspensionAction}
                    fields={{ uid: member.uid, decision: "reactivate" }}
                    submitLabel="Reactivate member"
                    confirmLabel="Confirm reactivation"
                    prompt="Reactivate this member? They can publish rides and request to join again."
                    tone="primary"
                    withReason
                    reasonLabel="Reactivation note (optional, internal)"
                  />
                </div>
              )}
            </div>
            <div className="mt-4 border-t border-brand-border pt-4">
              <h2 className="text-base font-extrabold text-brand-navy">Verification</h2>
              {result.driver ? (
                <p className="mt-2 text-sm text-brand-navy-soft">
                  Driver application: <strong>{statusLabel(result.driver.status)}</strong>{" "}
                  <Link href={`/drivers/${member.uid}`} className="font-semibold text-brand-orange-strong hover:underline">
                    Open application →
                  </Link>
                </p>
              ) : (
                <p className="mt-2 text-sm text-brand-muted">No driver application.</p>
              )}
              <p className="mt-2 text-sm text-brand-navy-soft">
                Rating: {result.summary ? `${result.summary.averageRating.toFixed(1)} ★ (${result.summary.ratingsCount})` : "No ratings yet"}
              </p>
            </div>
          </section>

          <div className="space-y-6 lg:col-span-2">
            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Rides published</h2>
              {result.publishedRides.length === 0 ? (
                <p className="mt-2 text-sm text-brand-muted">No rides published.</p>
              ) : (
                <ul className="mt-3 divide-y divide-brand-border text-sm">
                  {result.publishedRides.map((ride) => (
                    <li key={ride.id} className="flex flex-wrap items-center gap-2 py-2">
                      <Link href={`/rides/${ride.id}`} className="min-w-0 flex-1 font-semibold text-brand-navy hover:underline">
                        {ride.origin} → {ride.destination}
                      </Link>
                      <span className="font-mono text-xs text-brand-muted">{ride.id}</span>
                      <StatusPill label={statusLabel(ride.status)} tone={ride.status === "completed" ? "ok" : ride.status === "cancelled" ? "bad" : "warn"} />
                      <span className="w-full text-xs text-brand-muted sm:w-auto">{formatDateTime(ride.departureAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Joined rides (join requests)</h2>
              {result.requests.length === 0 ? (
                <p className="mt-2 text-sm text-brand-muted">No join requests.</p>
              ) : (
                <ul className="mt-3 divide-y divide-brand-border text-sm">
                  {result.requests.map((request) => (
                    <li key={request.id} className="flex flex-wrap items-center gap-2 py-2">
                      <Link href={`/rides/${request.rideId}`} className="font-mono text-xs text-brand-navy hover:underline">
                        {request.rideId}
                      </Link>
                      <StatusPill label={statusLabel(request.status)} tone={request.status === "accepted" ? "ok" : request.status === "pending" ? "warn" : "bad"} />
                      <span className="text-brand-navy-soft">{request.seatsRequested} seat(s) · ₹{request.totalContribution}</span>
                      <span className="w-full text-xs text-brand-muted">{formatDateTime(request.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Reports about this member</h2>
              {result.reportsAbout.length === 0 ? (
                <p className="mt-2 text-sm text-brand-muted">No reports.</p>
              ) : (
                <ul className="mt-3 divide-y divide-brand-border text-sm">
                  {result.reportsAbout.map((report) => (
                    <li key={report.id} className="flex flex-wrap items-center gap-2 py-2">
                      <Link href={`/reports/${report.id}`} className="font-semibold text-brand-navy hover:underline">
                        {REPORT_CATEGORY_LABELS[report.category] ?? report.category}
                      </Link>
                      <StatusPill label={REPORT_STATUS_LABELS[report.status] ?? statusLabel(report.status)} tone={report.status === "resolved" ? "ok" : report.status === "dismissed" ? "bad" : "warn"} />
                      <span className="w-full text-xs text-brand-muted">{formatDateTime(report.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <h2 className="mt-5 text-base font-extrabold text-brand-navy">Reports filed by this member</h2>
              {result.reportsBy.length === 0 ? (
                <p className="mt-2 text-sm text-brand-muted">No reports filed.</p>
              ) : (
                <ul className="mt-3 divide-y divide-brand-border text-sm">
                  {result.reportsBy.map((report) => (
                    <li key={report.id} className="flex flex-wrap items-center gap-2 py-2">
                      <Link href={`/reports/${report.id}`} className="font-semibold text-brand-navy hover:underline">
                        {REPORT_CATEGORY_LABELS[report.category] ?? report.category}
                      </Link>
                      <StatusPill label={REPORT_STATUS_LABELS[report.status] ?? statusLabel(report.status)} tone={report.status === "resolved" ? "ok" : report.status === "dismissed" ? "bad" : "warn"} />
                      <span className="w-full text-xs text-brand-muted">{formatDateTime(report.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Block records</h2>
              <div className="mt-2 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <h3 className="font-semibold text-brand-muted">Blocked by this member ({result.blocksMade.length})</h3>
                  {result.blocksMade.length === 0 ? (
                    <p className="mt-1 text-brand-muted">None.</p>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {result.blocksMade.map((block) => (
                        <li key={block.id}>
                          <Link href={`/members/${block.blockedId}`} className="font-semibold text-brand-orange-strong hover:underline">{block.blockedId}</Link>
                          <span className="block text-xs text-brand-muted">{formatDateTime(block.createdAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-brand-muted">Blocked by others ({result.blockedBy.length})</h3>
                  {result.blockedBy.length === 0 ? (
                    <p className="mt-1 text-brand-muted">None.</p>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {result.blockedBy.map((block) => (
                        <li key={block.id}>
                          <Link href={`/members/${block.blockerId}`} className="font-semibold text-brand-orange-strong hover:underline">{block.blockerId}</Link>
                          <span className="block text-xs text-brand-muted">{formatDateTime(block.createdAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Ratings received</h2>
              {result.ratings.length === 0 ? (
                <p className="mt-2 text-sm text-brand-muted">No ratings yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-brand-border text-sm">
                  {result.ratings.map((rating) => (
                    <li key={rating.id} className="py-2">
                      <p className="font-semibold text-brand-navy">{"★".repeat(rating.rating)}{"☆".repeat(5 - rating.rating)} · {rating.raterName}</p>
                      {rating.review ? <p className="text-brand-navy-soft">{rating.review}</p> : null}
                      <p className="text-xs text-brand-muted">{formatDateTime(rating.createdAt)} · {rating.rideId}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-brand-border bg-brand-surface p-4">
              <h2 className="text-base font-extrabold text-brand-navy">Audit history</h2>
              {result.audit.length === 0 ? (
                <EmptyState title="No admin actions for this member" message="Suspensions, reactivations and verification decisions appear here." />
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
