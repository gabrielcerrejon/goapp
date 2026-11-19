export default function AdminDashboardLoading() {
  return (
    <div className="space-y-5 sm:space-y-7 pb-10 w-full max-w-full min-w-0 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 pb-1 border-b border-neutral-200/60">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-44 bg-neutral-200 rounded-lg" />
            <div className="h-5 w-20 bg-emerald-100 rounded-full" />
          </div>
          <div className="h-3.5 w-72 bg-neutral-200/70 rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 bg-neutral-200 rounded-lg" />
          <div className="h-8 w-28 bg-neutral-200 rounded-lg" />
        </div>
      </div>

      {/* 4 KPI Cards Skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-1 bg-neutral-100/70 rounded-2xl border border-neutral-200/80">
            <div className="bg-white rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-3 w-20 bg-neutral-200 rounded-sm" />
                <div className="h-7 w-7 bg-neutral-100 rounded-lg" />
              </div>
              <div className="h-7 w-28 bg-neutral-300 rounded-md" />
              <div className="h-2.5 w-36 bg-neutral-100 rounded-sm" />
            </div>
          </div>
        ))}
      </div>

      {/* 3 Charts Skeleton */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-4 w-36 bg-neutral-200 rounded-sm" />
          <div className="h-7 w-40 bg-neutral-200 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-1 bg-neutral-100/70 rounded-2xl border border-neutral-200/80">
              <div className="bg-white rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-4 w-24 bg-neutral-200 rounded-sm" />
                  <div className="h-4 w-16 bg-neutral-100 rounded-full" />
                </div>
                <div className="h-6 w-20 bg-neutral-200 rounded-md" />
                <div className="h-44 w-full bg-neutral-100/80 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pulse / Activity Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-1 bg-neutral-100/70 rounded-2xl border border-neutral-200/80">
          <div className="bg-white rounded-xl p-5 space-y-4">
            <div className="h-4 w-32 bg-neutral-200 rounded-sm" />
            <div className="space-y-3">
              {[1, 2, 3, 4].map((j) => (
                <div key={j} className="h-10 w-full bg-neutral-100 rounded-lg" />
              ))}
            </div>
          </div>
        </div>
        <div className="p-1 bg-neutral-100/70 rounded-2xl border border-neutral-200/80">
          <div className="bg-white rounded-xl p-5 space-y-4">
            <div className="h-4 w-32 bg-neutral-200 rounded-sm" />
            <div className="space-y-3">
              {[1, 2, 3, 4].map((j) => (
                <div key={j} className="h-10 w-full bg-neutral-100 rounded-lg" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
