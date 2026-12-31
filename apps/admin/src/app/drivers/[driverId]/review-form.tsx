"use client";

import { useActionState } from "react";

import type { ReviewState } from "@/lib/action-states";

import { reviewDriverAction } from "./actions";

const INITIAL_STATE: ReviewState = { error: null };

export function ReviewForm({ driverId }: { driverId: string }) {
  const [state, formAction, pending] = useActionState(reviewDriverAction, INITIAL_STATE);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="driverId" value={driverId} />

      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-brand-error/30 bg-brand-error-soft px-3.5 py-2.5 text-sm font-medium text-brand-error"
        >
          {state.error}
        </p>
      ) : null}

      <div>
        <label htmlFor="review-note" className="block text-sm font-semibold text-brand-navy">
          Reason <span className="font-normal text-brand-muted">(required when rejecting)</span>
        </label>
        <textarea
          id="review-note"
          name="note"
          rows={3}
          maxLength={500}
          disabled={pending}
          placeholder="Explain what needs to be fixed before the member can resubmit."
          className="mt-1.5 block w-full rounded-lg border border-brand-border-strong bg-brand-surface px-3.5 py-2.5 text-base text-brand-navy placeholder:text-brand-muted focus:border-brand-orange focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 disabled:opacity-70"
        />
        <p className="mt-1 text-xs text-brand-muted">
          Shown to the driver when rejected. Up to 500 characters.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={pending}
          className="inline-flex flex-1 items-center justify-center rounded-xl bg-brand-success-strong px-4 py-3 text-base font-bold text-white transition-colors hover:bg-[#0a5245] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {pending ? "Saving…" : "Approve member"}
        </button>
        <button
          type="submit"
          name="decision"
          value="reject"
          disabled={pending}
          className="inline-flex flex-1 items-center justify-center rounded-xl border-2 border-brand-error bg-brand-surface px-4 py-3 text-base font-bold text-brand-error transition-colors hover:bg-brand-error-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-error focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
        >
          Reject application
        </button>
      </div>

      <p className="text-xs text-brand-muted">
        Approving lets the driver publish rides. Every decision is recorded in the audit log.
      </p>
    </form>
  );
}
