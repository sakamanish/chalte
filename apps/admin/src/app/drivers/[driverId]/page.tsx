import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminHeader } from "@/components/AdminHeader";
import { ErrorPanel } from "@/components/ErrorPanel";
import { DetailSkeleton } from "@/components/Skeletons";
import { StatusChip, STATUS_LABELS } from "@/components/StatusChip";
import { getAdminSession } from "@/lib/admin-auth";
import { getDriverApplication, isSafeLicencePath, licenceFileName } from "@/lib/drivers";
import { formatDateTime, formatPhone, orDash } from "@/lib/format";

import { ReviewForm } from "./review-form";

const IMAGE_EXTENSION = /\.(png|jpe?g|webp|gif)$/i;

export default function DriverApplicationPage({
  params,
  searchParams,
}: {
  params: Promise<{ driverId: string }>;
  searchParams: Promise<{ reviewed?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <DriverApplicationDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function DriverApplicationDetail({
  params,
  searchParams,
}: {
  params: Promise<{ driverId: string }>;
  searchParams: Promise<{ reviewed?: string | string[] }>;
}) {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login");
  }

  const { driverId } = await params;
  const result = await getDriverApplication(driverId);
  if (result.loadError) {
    return (
      <PageShell email={session.email ?? session.token.phone_number ?? null}>
        <ErrorPanel
          title="Application didn't load"
          message={result.loadError}
          retryHref={`/drivers/${driverId}`}
        />
      </PageShell>
    );
  }

  const application = result.application;
  if (!application) {
    notFound();
  }

  const reviewed = (await searchParams).reviewed;
  const showReviewedBanner =
    reviewed === "1" && (application.status === "approved" || application.status === "rejected");
  const hasDocument = Boolean(
    application.licenceStoragePath &&
      isSafeLicencePath(application.uid, application.licenceStoragePath),
  );

  return (
    <PageShell email={session.email ?? session.token.phone_number ?? null}>
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm font-semibold text-brand-navy-soft hover:text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
      >
        <span aria-hidden="true">←</span> All applications
      </Link>

      <header className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
            {application.applicant?.name ?? "Unnamed driver"}
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            {formatPhone(application.applicant?.phone ?? null)}
            {application.applicant?.email ? ` · ${application.applicant.email}` : ""}
          </p>
        </div>
        <StatusChip status={application.status} />
      </header>

      {showReviewedBanner ? (
        <p
          role="status"
          className="mt-4 rounded-xl border border-brand-success/30 bg-brand-success-soft px-4 py-3 text-sm font-semibold text-brand-success-strong"
        >
          Application {STATUS_LABELS[application.status].toLowerCase()}. The driver&apos;s status is
          now visible in the app.
        </p>
      ) : null}

      {application.status === "pending" ? null : (
        <p className="mt-4 rounded-xl border border-brand-border bg-brand-surface px-4 py-3 text-sm text-brand-navy-soft">
          {application.status === "approved"
            ? "This driver is approved and can publish rides in the Chalte app."
            : application.status === "rejected"
              ? "This driver was rejected. They can update and resubmit their application from the app."
              : application.status === "suspended"
                ? "This driver is suspended and cannot publish rides."
                : "This application has an unrecognised status and cannot be reviewed here."}
        </p>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-5">
        <section aria-labelledby="applicant-title" className="rounded-xl border border-brand-border bg-brand-surface p-5 lg:col-span-3">
          <h2 id="applicant-title" className="text-base font-bold text-brand-navy">
            Applicant & vehicle
          </h2>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Field label="Name" value={orDash(application.applicant?.name)} />
            <Field label="Phone" value={formatPhone(application.applicant?.phone ?? null)} />
            <Field label="Email" value={orDash(application.applicant?.email)} />
            <Field label="Driver UID" value={application.uid} mono />
            <Field label="Licence number" value={orDash(application.licenseNumber)} />
            <Field label="Passenger seats" value={orDash(application.vehicle?.passengerSeats)} />
            <Field label="Vehicle make" value={orDash(application.vehicle?.make)} />
            <Field label="Vehicle model" value={orDash(application.vehicle?.model)} />
            <Field label="Registration number" value={orDash(application.vehicle?.registrationNumber)} />
            <Field label="Submitted" value={formatDateTime(application.submittedAt)} />
            <Field label="Last updated" value={formatDateTime(application.updatedAt)} />
          </dl>
        </section>

        <section aria-labelledby="document-title" className="rounded-xl border border-brand-border bg-brand-surface p-5 lg:col-span-2">
          <h2 id="document-title" className="text-base font-bold text-brand-navy">
            Driving licence
          </h2>
          {hasDocument && application.licenceStoragePath ? (
            <LicenceDocument
              driverId={application.uid}
              fileName={licenceFileName(application.licenceStoragePath)}
              storagePath={application.licenceStoragePath}
            />
          ) : (
            <p className="mt-3 rounded-lg border border-dashed border-brand-border-strong bg-brand-muted-surface p-4 text-sm text-brand-muted">
              No licence document is attached to this application.
            </p>
          )}
        </section>
      </div>

      <section aria-labelledby="review-title" className="mt-4 rounded-xl border border-brand-border bg-brand-surface p-5">
        <h2 id="review-title" className="text-base font-bold text-brand-navy">
          {application.status === "pending" ? "Review decision" : "Review record"}
        </h2>

        {application.status === "pending" ? (
          <div className="mt-3">
            <ReviewForm driverId={application.uid} />
          </div>
        ) : application.status === "approved" || application.status === "rejected" ? (
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Field label="Decision" value={STATUS_LABELS[application.status]} />
            <Field label="Reviewed at" value={formatDateTime(application.reviewedAt)} />
            <Field
              label="Reviewed by"
              value={result.reviewerEmail ?? orDash(application.reviewedBy)}
            />
            <Field
              label="Reviewer UID"
              value={orDash(application.reviewedBy)}
              mono={Boolean(application.reviewedBy)}
            />
            {application.reviewNote ? (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold tracking-wide text-brand-muted uppercase">
                  Reason shown to the driver
                </dt>
                <dd className="mt-0.5 text-brand-navy">{application.reviewNote}</dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <p className="mt-2 text-sm text-brand-muted">
            No further review actions are available for this status.
          </p>
        )}
      </section>
    </PageShell>
  );
}

function PageShell({ email, children }: { email: string | null; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-brand-warm">
      <AdminHeader email={email} active="drivers" />
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold tracking-wide text-brand-muted uppercase">{label}</dt>
      <dd className={`mt-0.5 break-words text-brand-navy ${mono ? "font-mono text-xs" : "font-medium"}`}>
        {value}
      </dd>
    </div>
  );
}

function LicenceDocument({
  driverId,
  fileName,
  storagePath,
}: {
  driverId: string;
  fileName: string;
  storagePath: string;
}) {
  const documentUrl = `/api/driver-documents/${encodeURIComponent(driverId)}`;
  const isImage = IMAGE_EXTENSION.test(storagePath);

  return (
    <div className="mt-3">
      {isImage ? (
        <Image
          src={documentUrl}
          alt={`Driving licence uploaded by driver ${driverId}`}
          width={960}
          height={720}
          unoptimized
          className="h-auto max-h-[420px] w-full rounded-lg border border-brand-border bg-brand-muted-surface object-contain"
        />
      ) : (
        <div className="rounded-lg border border-brand-border bg-brand-muted-surface p-4 text-sm text-brand-navy-soft">
          This licence was uploaded as a PDF or other document format. Open it in a new tab to
          review it.
        </div>
      )}
      <p className="mt-2 truncate text-xs text-brand-muted" title={fileName}>
        {fileName}
      </p>
      <a
        href={documentUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex rounded-lg border border-brand-border-strong px-3.5 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
      >
        Open document in a new tab
      </a>
    </div>
  );
}
