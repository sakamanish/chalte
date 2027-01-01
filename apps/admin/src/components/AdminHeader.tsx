import Link from "next/link";

import { signOutAction } from "@/app/login/actions";
import { BrandMark } from "@/components/BrandMark";

export type AdminSection =
  | "overview"
  | "drivers"
  | "members"
  | "rides"
  | "joinRequests"
  | "reports"
  | "auditLogs";

const NAV: { key: AdminSection; href: string; label: string }[] = [
  { key: "overview", href: "/", label: "Overview" },
  { key: "drivers", href: "/drivers", label: "Member verification" },
  { key: "members", href: "/members", label: "Members" },
  { key: "rides", href: "/rides", label: "Rides" },
  { key: "joinRequests", href: "/join-requests", label: "Join requests" },
  { key: "reports", href: "/reports", label: "Reports" },
  { key: "auditLogs", href: "/audit-logs", label: "Audit log" },
];

interface AdminHeaderProps {
  email: string | null;
  active?: AdminSection;
}

export function AdminHeader({ email, active }: AdminHeaderProps) {
  return (
    <header className="border-b border-brand-border bg-brand-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange">
          <BrandMark />
          <span className="sr-only">Chalte admin home</span>
        </Link>
        <nav aria-label="Admin" className="order-3 w-full sm:order-none sm:w-auto">
          <ul className="flex flex-wrap gap-1.5">
            {NAV.map((item) => {
              const isActive = active === item.key;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex rounded-full px-3 py-1.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange ${
                      isActive
                        ? "bg-brand-orange-soft text-brand-orange-strong"
                        : "text-brand-navy-soft hover:bg-brand-muted-surface"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {email ? (
            <span className="hidden max-w-[220px] truncate text-sm text-brand-muted md:inline" title={email}>
              {email}
            </span>
          ) : null}
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-lg border border-brand-border-strong px-3 py-1.5 text-sm font-semibold text-brand-navy transition-colors hover:bg-brand-muted-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
