import { Shell } from "@/components/page-head";

// Every page renders on the server per request; this boundary lets a click switch pages at once
// (and lets <Link> prefetch up to here) instead of waiting for the server round trip.
export default function Loading() {
  const bar = "animate-pulse rounded-md bg-raised";
  return (
    <Shell>
      <div className="border-b border-line pb-8" aria-busy="true" aria-label="Loading">
        <div className={`${bar} h-3 w-40`} />
        <div className={`${bar} mt-4 h-10 w-full max-w-md`} />
        <div className={`${bar} mt-4 h-4 w-full max-w-2xl`} />
        <div className={`${bar} mt-2 h-4 w-2/3 max-w-xl`} />
      </div>
      <div className="mt-8 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface" />
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface" />
      </div>
    </Shell>
  );
}
