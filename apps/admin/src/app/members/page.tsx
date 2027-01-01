import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { EmptyState, ErrorPanel } from "@/components/ErrorPanel";
import { PaginationLink, StatusPill, statusLabel } from "@/components/Formatters";
import { ListSkeleton } from "@/components/Skeletons";
import { getAdminSession } from "@/lib/admin-auth";
import { firstParam, listHref } from "@/lib/admin-common";
import { formatDateTime, formatPhone, orDash } from "@/lib/format";
import { listMembers } from "@/lib/members-admin";

export const metadata = {
  title: "Members · Chalte Admin",
};

export default function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <MembersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MembersContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const token = firstParam(params.page);
  const result = await listMembers({ q, token });

  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={session.email ?? session.token.phone_number ?? null} active="members" />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <section aria-labelledby="page-title">
          <h1 id="page-title" className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            Members
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-brand-muted sm:text-base">
            Search by name, phone number or member ID. Open a member to see rides, reports and account controls.
          </p>
        </section>

        <form method="get" action="/members" className="mt-5 flex flex-wrap gap-2" role="search">
          <label className="sr-only" htmlFor="member-search">
            Search members
          </label>
          <input
            id="member-search"
            name="q"
            defaultValue={q}
            placeholder="Name, phone or member ID"
            className="min-w-[220px] flex-1 rounded-lg border border-brand-border-strong bg-white px-3.5 py-2 text-sm text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
          />
          <button
            type="submit"
            className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
          >
            Search
          </button>
          {q ? (
            <Link
              href="/members"
              className="rounded-lg border border-brand-border-strong px-4 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
            >
              Clear
            </Link>
          ) : null}
        </form>

        <section aria-live="polite" className="mt-5">
          {result.loadError ? (
            <ErrorPanel title="Members didn't load" message={result.loadError} retryHref={listHref("/members", { q })} />
          ) : result.members.length === 0 ? (
            <EmptyState
              title={q ? "No members match this search" : "No members yet"}
              message={
                q
                  ? "Try a full or partial name, a +91 phone number, or an exact member ID."
                  : "Registered members appear here after they create an account in the Chalte app."
              }
              actionHref={q ? "/members" : undefined}
              actionLabel={q ? "View all members" : undefined}
            />
          ) : (
            <>
              <p className="mb-2 text-sm text-brand-muted">
                {q ? `${result.members.length} match${result.members.length === 1 ? "" : "es"} for “${q}”` : `Showing ${result.page.shown} member${result.page.shown === 1 ? "" : "s"}`}
              </p>
              <div className="overflow-x-auto rounded-xl border border-brand-border bg-brand-surface">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-brand-muted-surface text-xs uppercase tracking-wide text-brand-muted">
                    <tr>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Verification</th>
                      <th className="px-4 py-3">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {result.members.map((member) => (
                      <tr key={member.uid} className="hover:bg-brand-muted-surface/60">
                        <td className="px-4 py-3">
                          <Link
                            href={`/members/${member.uid}`}
                            className="font-semibold text-brand-navy hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
                          >
                            {member.name ?? "Unnamed member"}
                          </Link>
                          <p className="font-mono text-xs text-brand-muted">{member.uid}</p>
                        </td>
                        <td className="px-4 py-3 text-brand-navy-soft">{formatPhone(member.phone)}</td>
                        <td className="px-4 py-3">
                          {member.isActive ? (
                            <StatusPill label="Active" tone="ok" />
                          ) : (
                            <StatusPill label="Suspended" tone="bad" />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {member.driverStatus ? (
                            <StatusPill label={statusLabel(member.driverStatus)} tone={member.driverStatus === "approved" ? "ok" : member.driverStatus === "pending" ? "warn" : "bad"} />
                          ) : (
                            <span className="text-brand-muted">{orDash(null)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-brand-muted">{formatDateTime(member.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationLink path="/members" params={{ q }} page={result.page} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
