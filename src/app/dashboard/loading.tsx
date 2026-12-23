export default function DashboardLoading() {
  return (
    <div className="w-full space-y-6 animate-pulse">
      {/* Header skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-stone-200/80" />
          <div className="space-y-2">
            <div className="h-5 w-48 rounded-lg bg-stone-200/90" />
            <div className="h-3.5 w-64 rounded-md bg-stone-200/60" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 rounded-xl bg-stone-200/70" />
          <div className="h-9 w-28 rounded-xl bg-[#cde0ad]/50" />
        </div>
      </div>

      {/* KPI cards skeleton */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-20 rounded bg-stone-200/70" />
              <div className="h-4 w-4 rounded bg-stone-200/60" />
            </div>
            <div className="mt-3 h-7 w-24 rounded-md bg-stone-200/90" />
            <div className="mt-2 h-3 w-28 rounded bg-stone-200/50" />
          </div>
        ))}
      </div>

      {/* Content card skeleton */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div className="h-4 w-40 rounded bg-stone-200/80" />
          <div className="h-9 w-56 rounded-xl bg-stone-100" />
        </div>
        <div className="mt-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 rounded-xl border border-stone-100 bg-[#fafaf8] px-4 py-3.5"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-stone-200/70" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-32 rounded bg-stone-200/80" />
                  <div className="h-3 w-48 rounded bg-stone-200/50" />
                </div>
              </div>
              <div className="h-6 w-20 rounded-full bg-stone-200/70" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
