import Link from "next/link";

interface ErrorPanelProps {
  title: string;
  message: string;
  retryHref?: string;
}

export function ErrorPanel({ title, message, retryHref = "/" }: ErrorPanelProps) {
  return (
    <div role="alert" className="rounded-xl border border-brand-error/30 bg-brand-error-soft p-5">
      <h2 className="text-base font-bold text-brand-error">{title}</h2>
      <p className="mt-1 text-sm text-brand-navy-soft">{message}</p>
      <Link
        href={retryHref}
        className="mt-3 inline-flex rounded-lg bg-brand-navy px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-navy-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
      >
        Try again
      </Link>
    </div>
  );
}

export function EmptyState({ title, message, actionHref, actionLabel }: { title: string; message: string; actionHref?: string; actionLabel?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-brand-border-strong bg-brand-surface p-8 text-center">
      <p className="text-base font-bold text-brand-navy">{title}</p>
      <p className="mt-1 text-sm text-brand-muted">{message}</p>
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="mt-4 inline-flex rounded-lg border border-brand-border-strong px-3.5 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}
