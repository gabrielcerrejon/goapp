export default function AccountLoading() {
  return (
    <div className="w-full max-w-2xl bg-white dark:bg-[#0A1128] p-4 sm:p-6 shadow-xs border border-neutral-200 dark:border-white/10 rounded-2xl animate-pulse space-y-6">
      <div className="h-7 w-48 bg-neutral-200 dark:bg-white/10 rounded-lg" />
      
      {/* Avatar block */}
      <div className="p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-white/5 border border-neutral-200/80 dark:border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-neutral-200 dark:bg-white/10 shrink-0" />
          <div className="space-y-2">
            <div className="h-4 w-28 bg-neutral-200 dark:bg-white/10 rounded" />
            <div className="h-3 w-40 bg-neutral-100 dark:bg-white/5 rounded" />
          </div>
        </div>
        <div className="h-8 w-28 bg-neutral-200 dark:bg-white/10 rounded-xl" />
      </div>

      {/* Form Fields */}
      <div className="space-y-4">
        <div className="h-10 w-full bg-neutral-100 dark:bg-white/5 rounded-lg" />
        <div className="grid grid-cols-2 gap-4">
          <div className="h-10 bg-neutral-100 dark:bg-white/5 rounded-lg" />
          <div className="h-10 bg-neutral-100 dark:bg-white/5 rounded-lg" />
        </div>
        <div className="h-10 w-full bg-neutral-100 dark:bg-white/5 rounded-lg" />
        <div className="grid grid-cols-2 gap-4">
          <div className="h-10 bg-neutral-100 dark:bg-white/5 rounded-lg" />
          <div className="h-10 bg-neutral-100 dark:bg-white/5 rounded-lg" />
        </div>
      </div>

      <div className="h-10 w-36 bg-neutral-900/50 dark:bg-white/20 rounded-lg" />
    </div>
  );
}
