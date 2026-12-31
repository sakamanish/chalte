export function ListSkeleton() {
  return (
    <div className="min-h-screen bg-brand-warm" aria-busy="true" aria-label="Loading member verifications">
      <div className="border-b border-brand-border bg-brand-surface">
        <div className="mx-auto flex h-[61px] w-full max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <span className="h-9 w-9 rounded-[10px] bg-brand-border" />
          <span className="h-5 w-20 rounded bg-brand-border" />
          <span className="ml-auto h-8 w-24 rounded-lg bg-brand-border" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <span className="block h-8 w-56 rounded bg-brand-border" />
        <span className="mt-2 block h-4 w-full max-w-md rounded bg-brand-border" />
        <div className="mt-6 flex gap-2">
          {[0, 1, 2, 3, 4].map((item) => (
            <span key={item} className="h-8 w-20 rounded-full bg-brand-border" />
          ))}
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <span key={item} className="block h-36 rounded-xl bg-brand-border/70" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="min-h-screen bg-brand-warm" aria-busy="true" aria-label="Loading member verification">
      <div className="border-b border-brand-border bg-brand-surface">
        <div className="mx-auto flex h-[61px] w-full max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <span className="h-9 w-9 rounded-[10px] bg-brand-border" />
          <span className="h-5 w-20 rounded bg-brand-border" />
          <span className="ml-auto h-8 w-24 rounded-lg bg-brand-border" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <span className="block h-4 w-28 rounded bg-brand-border" />
        <span className="mt-4 block h-8 w-64 max-w-full rounded bg-brand-border" />
        <span className="mt-6 block h-48 rounded-xl bg-brand-border/70" />
        <span className="mt-4 block h-32 rounded-xl bg-brand-border/70" />
      </div>
    </div>
  );
}
