import type { DriverApplication } from "@/lib/drivers";

type DisplayStatus = DriverApplication["status"];

const STATUS_STYLES: Record<DisplayStatus, string> = {
  pending: "bg-brand-orange-soft text-brand-orange-strong border-brand-orange/40",
  approved: "bg-brand-success-soft text-brand-success-strong border-brand-success/40",
  rejected: "bg-brand-error-soft text-brand-error border-brand-error/30",
  suspended: "bg-brand-border/60 text-brand-navy-soft border-brand-border-strong",
  unknown: "bg-brand-border/60 text-brand-muted border-brand-border-strong",
};

export const STATUS_LABELS: Record<DisplayStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
  unknown: "Unknown",
};

export function StatusChip({ status }: { status: DisplayStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        STATUS_STYLES[status]
      }`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
