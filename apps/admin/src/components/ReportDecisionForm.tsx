"use client";

import { useActionState } from "react";

import type { ModerationState } from "@/lib/action-states";

interface ReportDecisionFormProps {
  action: (previous: ModerationState, formData: FormData) => Promise<ModerationState>;
  reportId: string;
  currentStatus: string;
  statusOptions: { value: string; label: string }[];
  existingNote: string | null;
}

const INITIAL_STATE: ModerationState = { error: null };

export function ReportDecisionForm({
  action,
  reportId,
  currentStatus,
  statusOptions,
  existingNote,
}: ReportDecisionFormProps) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);
  const terminal = currentStatus === "resolved" || currentStatus === "dismissed";

  return (
    <form action={formAction} className="mt-3 space-y-3 rounded-xl border border-brand-border bg-brand-surface p-4">
      <input type="hidden" name="reportId" value={reportId} />
      <label className="block text-sm font-semibold text-brand-navy-soft">
        Status
        <select
          name="status"
          defaultValue={currentStatus}
          disabled={terminal}
          className="mt-1 block w-full rounded-lg border border-brand-border-strong bg-white px-3 py-2 text-sm text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange disabled:opacity-60"
        >
          <option value={currentStatus}>{statusOptions.find((o) => o.value === currentStatus)?.label ?? currentStatus}</option>
          {statusOptions
            .filter((option) => option.value !== currentStatus)
            .map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
        </select>
      </label>
      <label className="block text-sm font-semibold text-brand-navy-soft">
        Internal admin note {terminal ? "(saving a note keeps the final status)" : ""}
        <textarea
          name="note"
          rows={3}
          maxLength={1000}
          defaultValue={existingNote ?? ""}
          className="mt-1 block w-full rounded-lg border border-brand-border-strong bg-white px-3 py-2 text-sm text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
        />
      </label>
      <p className="text-xs text-brand-muted">
        Notes are internal. Resolving or dismissing needs a short note. Final decisions can&apos;t be reopened.
      </p>
      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-brand-error/30 bg-brand-error-soft px-3.5 py-2.5 text-sm font-medium text-brand-error"
        >
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-brand-navy px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-navy/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange disabled:opacity-60"
      >
        {pending ? "Saving…" : terminal ? "Save note" : "Save update"}
      </button>
    </form>
  );
}
