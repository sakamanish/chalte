"use client";

import { useActionState, useState } from "react";

import type { ModerationState } from "@/lib/action-states";

interface ReasonActionFormProps {
  action: (previous: ModerationState, formData: FormData) => Promise<ModerationState>;
  fields: Record<string, string>;
  submitLabel: string;
  confirmLabel: string;
  prompt: string;
  tone?: "danger" | "primary";
  withReason?: boolean;
  reasonLabel?: string;
  reasonRequired?: boolean;
}

const INITIAL_STATE: ModerationState = { error: null };

export function ReasonActionForm({
  action,
  fields,
  submitLabel,
  confirmLabel,
  prompt,
  tone = "danger",
  withReason = false,
  reasonLabel = "Reason (internal)",
  reasonRequired = false,
}: ReasonActionFormProps) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange ${
          tone === "danger"
            ? "border border-brand-error/40 bg-brand-error-soft text-brand-error hover:bg-brand-error/10"
            : "border border-brand-border-strong bg-brand-surface text-brand-navy hover:bg-brand-muted-surface"
        }`}
      >
        {submitLabel}
      </button>
    );
  }

  return (
    <form action={formAction} className="mt-2 rounded-xl border border-brand-border bg-brand-surface p-4">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <p className="text-sm font-medium text-brand-navy">{prompt}</p>
      {withReason ? (
        <label className="mt-3 block text-sm font-semibold text-brand-navy-soft">
          {reasonLabel}
          <textarea
            name="reason"
            rows={2}
            required={reasonRequired}
            maxLength={300}
            className="mt-1 block w-full rounded-lg border border-brand-border-strong bg-white px-3 py-2 text-sm text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
          />
        </label>
      ) : null}
      {state.error ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-brand-error/30 bg-brand-error-soft px-3.5 py-2.5 text-sm font-medium text-brand-error"
        >
          {state.error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange disabled:opacity-60 ${
            tone === "danger"
              ? "bg-brand-error text-white hover:bg-brand-error/90"
              : "bg-brand-navy text-white hover:bg-brand-navy/90"
          }`}
        >
          {pending ? "Working…" : confirmLabel}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={pending}
          className="rounded-lg border border-brand-border-strong px-3.5 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-muted-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
