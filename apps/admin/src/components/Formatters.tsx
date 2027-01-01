import Link from "next/link";

import type { PageLink } from "@/lib/admin-common";

export function StatusPill({ label, tone }: { label: string; tone?: "ok" | "warn" | "bad" | "neutral" }) {
  const className =
    tone === "ok"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : tone === "warn"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : tone === "bad"
          ? "bg-brand-error-soft text-brand-error border-brand-error/30"
          : "bg-brand-border/40 text-brand-navy-soft border-brand-border";
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-bold ${className}`}>
      {label}
    </span>
  );
}

export function rideStatusTone(status: string): "ok" | "warn" | "bad" | "neutral" {
  if (status === "completed" || status === "accepted" || status === "approved" || status === "resolved") return "ok";
  if (status === "published" || status === "pending" || status === "open" || status === "under_review" || status === "in_progress") return "warn";
  if (status === "cancelled" || status === "rejected" || status === "dismissed") return "bad";
  return "neutral";
}

export function statusLabel(status: string): string {
  if (status === "in_progress") return "In progress";
  if (status === "under_review") return "Under review";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function PaginationLink({
  path,
  params,
  page,
}: {
  path: string;
  params: Record<string, string>;
  page: PageLink;
}) {
  if (!page.hasNext || !page.nextToken) return null;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  search.set("page", page.nextToken);
  return (
    <div className="mt-5">
      <Link
        href={`${path}?${search.toString()}`}
        className="inline-flex rounded-lg border border-brand-border-strong bg-brand-surface px-3.5 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
      >
        Next page →
      </Link>
    </div>
  );
}
