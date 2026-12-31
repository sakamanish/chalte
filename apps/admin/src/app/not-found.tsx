import Link from "next/link";

import { BrandMark } from "@/components/BrandMark";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-brand-warm px-4 py-10">
      <div className="w-full max-w-md text-center">
        <div className="mb-5 flex justify-center">
          <BrandMark />
        </div>
        <h1 className="text-2xl font-extrabold text-brand-navy">Application not found</h1>
        <p className="mt-2 text-sm text-brand-muted">
          This member verification doesn&apos;t exist or is no longer available.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-xl bg-brand-orange-strong px-4 py-2.5 text-sm font-bold text-white hover:bg-[#a8370a] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy"
        >
          Back to member verification
        </Link>
      </div>
    </main>
  );
}
