import { Suspense } from "react";

import { DriversOverview } from "@/components/DriversOverview";
import { ListSkeleton } from "@/components/Skeletons";

export const metadata = {
  title: "Driver verification · Chalte Admin",
};

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <DriversOverview searchParams={searchParams} />
    </Suspense>
  );
}
