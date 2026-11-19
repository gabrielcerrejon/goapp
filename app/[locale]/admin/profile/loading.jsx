export default function AdminProfileLoading() {
  return (
    <div className="w-full max-w-3xl space-y-6 sm:space-y-8 pb-16 min-w-0 animate-pulse">
      <div className="border-b border-gray-200 pb-4 space-y-2">
        <div className="h-7 w-64 bg-gray-200 rounded-lg" />
        <div className="h-4 w-96 bg-gray-200/70 rounded" />
      </div>

      <div className="bg-white rounded-2xl border border-gray-200/80 p-6 space-y-6 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-full bg-gray-200 shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="h-4 w-36 bg-gray-200 rounded" />
            <div className="h-3 w-64 bg-gray-100 rounded" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="h-10 w-full bg-gray-100 rounded-xl" />
          <div className="grid grid-cols-2 gap-4">
            <div className="h-10 bg-gray-100 rounded-xl" />
            <div className="h-10 bg-gray-100 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
