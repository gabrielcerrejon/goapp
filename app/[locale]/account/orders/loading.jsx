export default function AccountOrdersLoading() {
  return (
    <div className="space-y-8 animate-pulse">
      {/* Banner Skeleton */}
      <div className="rounded-3xl bg-neutral-900 p-6 md:p-8 space-y-3">
        <div className="h-5 w-40 bg-neutral-800 rounded-full" />
        <div className="h-7 w-80 bg-neutral-800 rounded-lg" />
        <div className="h-4 w-96 bg-neutral-800/80 rounded" />
      </div>

      {/* Orders Heading Skeleton */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-7 w-36 bg-neutral-200 dark:bg-white/10 rounded-lg" />
          <div className="h-6 w-24 bg-neutral-100 dark:bg-white/5 rounded-full" />
        </div>

        {/* Order Cards */}
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="p-5 bg-white dark:bg-[#0A1128] border border-neutral-200 dark:border-white/10 rounded-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-28 bg-neutral-200 dark:bg-white/10 rounded" />
              <div className="h-5 w-20 bg-neutral-100 dark:bg-white/5 rounded-full" />
            </div>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-neutral-100 dark:bg-white/5 rounded-xl shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="h-4 w-48 bg-neutral-200 dark:bg-white/10 rounded" />
                <div className="h-3 w-32 bg-neutral-100 dark:bg-white/5 rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
